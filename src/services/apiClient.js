import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

// REST API connection
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://api.gttms-cainta.local/v1';

const OFFLINE_QUEUE_KEY = '@gttms_offline_telemetry_queue';
const DEFAULT_ROUTE_ID = 2;

// --------------------------------------------------
// REST API HELPER
// --------------------------------------------------

async function safeRequest(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
      ...options,
    });

    if (!res.ok) {
      return { connected: false, status: res.status };
    }

    const data = await res.json();

    return { connected: true, data };
  } catch (error) {
    return {
      connected: false,
      offline: true,
      error: error.message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

// --------------------------------------------------
// SUPABASE DATABASE FUNCTIONS
// --------------------------------------------------

async function getRouteDetails(routeId = DEFAULT_ROUTE_ID) {
  const { data, error } = await supabase
    .from('route')
    .select('*')
    .eq('route_id', routeId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// Fetches the saved OSRM road geometry through the read-only
// Supabase RPC function. GeoJSON coordinates are [longitude, latitude].
async function getRoutePathGeoJSON(routeId = DEFAULT_ROUTE_ID) {
  const { data, error } = await supabase.rpc(
    'get_route_path_geojson',
    { p_route_id: routeId }
  );

  if (error) throw error;

  return data || null;
}

async function getPickupSpots(routeId = DEFAULT_ROUTE_ID) {
  const { data, error } = await supabase.rpc(
    'get_pickup_spots_with_coordinates',
    { p_route_id: routeId }
  );

  if (error) throw error;
  return data || [];
}

async function getRouteSchedule(routeId = DEFAULT_ROUTE_ID) {
  const { data, error } = await supabase
    .from('schedule')
    .select('*')
    .eq('route_id', routeId)
    .order('collection_date', { ascending: true });

  if (error) throw error;
  return data || [];
}

async function getAssignedTruck(routeId = DEFAULT_ROUTE_ID) {
  const { data: assignment, error: assignmentError } =
    await supabase
      .from('truck_assignment')
      .select('*')
      .eq('route_id', routeId)
      .eq('assignment_status', 'active')
      .order('assignment_id', { ascending: false })
      .limit(1)
      .maybeSingle();

  if (assignmentError) throw assignmentError;
  if (!assignment) return null;

  const { data: truck, error: truckError } = await supabase
    .from('truck')
    .select('*')
    .eq('truck_id', assignment.truck_id)
    .maybeSingle();

  if (truckError) throw truckError;

  return { ...assignment, truck };
}

// --------------------------------------------------
// RESIDENT ACCOUNT
// --------------------------------------------------

async function getResidentAccount() {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) throw authError;

  if (!user) {
    throw new Error('Your session has expired. Please log in again.');
  }

  const accountFields =
    'account_id, full_name, email, phone_number, username, role, status, auth_user_id';

  console.log('-----------------------------------');
  console.log('RESIDENT ACCOUNT LOOKUP');
  console.log('SUPABASE USER ID:', user.id);
  console.log('SUPABASE USER EMAIL:', user.email);
  console.log('-----------------------------------');

  // FIRST: Find the account using the Supabase Auth ID.
  const { data: linkedAccount, error: linkedError } = await supabase
    .from('account')
    .select(accountFields)
    .eq('auth_user_id', user.id)
    .ilike('role', 'resident')
    .maybeSingle();

  if (linkedError) {
    console.error('RESIDENT AUTH ID LOOKUP ERROR:', linkedError);
    throw linkedError;
  }

  if (linkedAccount) {
    return linkedAccount;
  }

  // SECOND: Try matching the authenticated email.
  if (!user.email) {
    throw new Error(
      'Your Supabase login has no email address. Cannot match your resident account.'
    );
  }

  const { data: emailMatches, error: emailError } = await supabase
    .from('account')
    .select(accountFields)
    .ilike('email', user.email)
    .ilike('role', 'resident')
    .limit(2);

  if (emailError) {
    console.error('RESIDENT EMAIL LOOKUP ERROR:', emailError);
    throw emailError;
  }

  if (!emailMatches || emailMatches.length === 0) {
    throw new Error(
      'No resident account was found for this login. Please check your account link in Supabase.'
    );
  }

  if (emailMatches.length > 1) {
    throw new Error(
      'Multiple resident accounts use this email address. Please check the account records in Supabase.'
    );
  }

  const emailAccount = emailMatches[0];

  if (
    emailAccount.auth_user_id &&
    emailAccount.auth_user_id !== user.id
  ) {
    throw new Error(
      'Your email matches a resident account, but that account is linked to another login.'
    );
  }

  return emailAccount;
}

async function getResidentProfileSettings() {
  return getResidentAccount();
}

// --------------------------------------------------
// RESIDENT PROFILE SETTINGS
// --------------------------------------------------

async function updateResidentProfile({ fullName, username }) {
  const cleanName = String(fullName || '').trim();
  const cleanUsername = String(username || '').trim();

  if (!cleanName) {
    throw new Error('Please enter your profile name.');
  }

  if (!cleanUsername) {
    throw new Error('Please enter your username.');
  }

  const account = await getResidentAccount();

  const { data, error } = await supabase
    .from('account')
    .update({
      full_name: cleanName,
      username: cleanUsername,
    })
    .eq('account_id', account.account_id)
    .select(
      'account_id, full_name, username, email, phone_number, role, status'
    )
    .single();

  if (error) {
    console.error('RESIDENT PROFILE UPDATE ERROR:', error);
    throw error;
  }

  return data;
}

async function updateResidentPassword({ password }) {
  const cleanPassword = String(password || '');

  if (cleanPassword.length < 8) {
    throw new Error('Your new password must contain at least 8 characters.');
  }

  const { data, error } = await supabase.auth.updateUser({
    password: cleanPassword,
  });

  if (error) {
    console.error('RESIDENT PASSWORD UPDATE ERROR:', error);
    throw error;
  }

  return data;
}

// --------------------------------------------------
// RESIDENT PHONE NUMBER CHANGE WITH OTP
// --------------------------------------------------

async function requestResidentPhoneChange({ phone }) {
  const cleanPhone = String(phone || '').trim();

  // Require international format, such as +639XXXXXXXXX.
  if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
    throw new Error(
      'Enter a valid international phone number, including the country code. Example: +639XXXXXXXXX'
    );
  }

  const { data, error } = await supabase.auth.updateUser({
    phone: cleanPhone,
  });

  if (error) {
    console.error('PHONE CHANGE OTP REQUEST ERROR:', error);
    throw error;
  }

  return {
    phone: cleanPhone,
    data,
  };
}

async function verifyResidentPhoneChange({ phone, otp }) {
  const cleanPhone = String(phone || '').trim();
  const cleanOtp = String(otp || '').trim();

  if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) {
    throw new Error('The phone number format is invalid.');
  }

  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new Error('Please enter the six-digit OTP.');
  }

  const { data: verifiedData, error: verifyError } =
    await supabase.auth.verifyOtp({
      phone: cleanPhone,
      token: cleanOtp,
      type: 'phone_change',
    });

  if (verifyError) {
    console.error('PHONE CHANGE OTP VERIFICATION ERROR:', verifyError);
    throw verifyError;
  }

  // Only update the account table after Supabase confirms the new phone.
  const account = await getResidentAccount();

  const { data, error } = await supabase
    .from('account')
    .update({
      phone_number: cleanPhone,
    })
    .eq('account_id', account.account_id)
    .select(
      'account_id, full_name, username, email, phone_number, role, status'
    )
    .single();

  if (error) {
    console.error('RESIDENT PHONE DATABASE UPDATE ERROR:', error);
    throw new Error(
      'Your phone was verified by Supabase, but your account profile could not be updated. Please contact the administrator.'
    );
  }

  return {
    user: verifiedData.user,
    account: data,
  };
}

// --------------------------------------------------
// RESIDENT HOME LOCATION
// --------------------------------------------------

async function getResidentLocation() {
  const account = await getResidentAccount();

  console.log(
    'LOADING RESIDENT PROFILE FOR ACCOUNT:',
    account.account_id
  );

  const { data, error } = await supabase
    .from('resident_profile')
    .select('resident_id, house_address, house_location')
    .eq('account_id', account.account_id)
    .maybeSingle();

  if (error) {
    console.error('RESIDENT PROFILE LOAD ERROR:', error);
    throw error;
  }

  if (!data) {
    throw new Error(
      'Your resident profile could not be found. Check the resident_profile account_id in Supabase.'
    );
  }

  console.log('RESIDENT PROFILE LOADED:', data.resident_id);
  console.log('RESIDENT HOUSE LOCATION:', data.house_location);

  return {
    ...data,
    account_id: account.account_id,
  };
}

async function saveResidentLocation({
  latitude,
  longitude,
  address,
}) {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('The selected coordinates are invalid.');
  }

  const cleanAddress = String(address || '').trim();

  if (!cleanAddress) {
    throw new Error(
      'The address is missing. Please select your location again.'
    );
  }

  const account = await getResidentAccount();

  console.log(
    'SAVING RESIDENT LOCATION FOR ACCOUNT:',
    account.account_id
  );

  // PostGIS geography point uses longitude first, latitude second.
  const geographyPoint =
    `SRID=4326;POINT(${longitude} ${latitude})`;

  const { data, error } = await supabase
    .from('resident_profile')
    .update({
      house_address: cleanAddress,
      house_location: geographyPoint,
    })
    .eq('account_id', account.account_id)
    .select('resident_id, house_address, house_location')
    .single();

  if (error) {
    console.error('RESIDENT LOCATION SAVE ERROR:', error);
    throw error;
  }

  console.log('RESIDENT LOCATION SAVED:', data);

  return data;
}

// --------------------------------------------------
// DRIVER GPS UPLOAD
// --------------------------------------------------

async function sendDriverGps({
  tripId,
  latitude,
  longitude,
  speed,
  bearing,
}) {
  if (!tripId) {
    throw new Error('Cannot upload GPS: active trip ID is missing.');
  }

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    throw new Error('Cannot upload GPS: invalid coordinates.');
  }

  const { error } = await supabase
    .from('gps_telemetry')
    .insert({
      trip_id: tripId,
      latitude,
      longitude,
      speed: Number.isFinite(speed) ? speed : null,
      bearing: Number.isFinite(bearing) ? bearing : null,
    });

  if (error) {
    console.error('Driver GPS upload failed:', error);
    throw error;
  }

  return { synced: true };
}

// --------------------------------------------------
// RESIDENT LIVE TRUCK LOCATIONS
// --------------------------------------------------

async function getLiveTrucks() {
  const { data, error } = await supabase
    .from('v_public_live_trucks')
    .select('*')
    .order('recorded_at', { ascending: false });

  if (error) {
    console.error('Live truck retrieval failed:', error);
    throw error;
  }

  return data || [];
}

// --------------------------------------------------
// COMPLETE ROUTE DATA
// --------------------------------------------------

async function getRouteData(routeId = DEFAULT_ROUTE_ID) {
  try {
    const [
      route,
      pickupSpots,
      schedules,
      assignedTruck,
      routePathGeoJSON,
    ] = await Promise.all([
      getRouteDetails(routeId),
      getPickupSpots(routeId),
      getRouteSchedule(routeId),
      getAssignedTruck(routeId),
      getRoutePathGeoJSON(routeId),
    ]);

    if (!route) {
      return {
        connected: false,
        error: 'Route not found.',
      };
    }

    return {
      connected: true,
      data: {
        route: {
          ...route,
          path_geojson: routePathGeoJSON,
        },
        pickupSpots,
        schedules,
        assignedTruck,
      },
    };
  } catch (error) {
    console.error('GTTMS database error:', error);

    return {
      connected: false,
      error: error.message,
    };
  }
}

// --------------------------------------------------
// GTTMS API
// --------------------------------------------------

export const gttmsApi = {
  getRouteDetails,
  getRoutePathGeoJSON,
  getPickupSpots,
  getRouteSchedule,
  getAssignedTruck,
  getRouteData,
  sendDriverGps,
  getLiveTrucks,

  getResidentLocation,
  saveResidentLocation,

  getResidentProfileSettings,
  updateResidentProfile,
  updateResidentPassword,
  requestResidentPhoneChange,
  verifyResidentPhoneChange,

  async syncRegistration(account) {
    return safeRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(account),
    });
  },

  async requestAdminPasswordReset({ contact, channel }) {
    return safeRequest('/auth/admin-reset-request', {
      method: 'POST',
      body: JSON.stringify({ contact, channel }),
    });
  },

  async requestResidentOtpReset({ phone }) {
    return safeRequest('/auth/resident-otp-request', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  },

  async verifyResidentOtpReset({ phone, otp, newPassword }) {
    return safeRequest('/auth/resident-otp-reset', {
      method: 'POST',
      body: JSON.stringify({ phone, otp, newPassword }),
    });
  },

  async streamDriverTelemetry(payload) {
    const result = await safeRequest('/telemetry/gps', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (!result.connected) {
      const existingRaw = await AsyncStorage.getItem(
        OFFLINE_QUEUE_KEY
      );

      const queue = existingRaw ? JSON.parse(existingRaw) : [];

      queue.push({
        ...payload,
        queuedAt: new Date().toISOString(),
      });

      await AsyncStorage.setItem(
        OFFLINE_QUEUE_KEY,
        JSON.stringify(queue)
      );

      return {
        synced: false,
        queuedCount: queue.length,
      };
    }

    const queuedCount = await this.flushOfflineQueue();

    return {
      synced: true,
      flushedCount: queuedCount,
    };
  },

  async flushOfflineQueue() {
    const existingRaw = await AsyncStorage.getItem(
      OFFLINE_QUEUE_KEY
    );

    if (!existingRaw) return 0;

    const queue = JSON.parse(existingRaw);
    if (!queue.length) return 0;

    const batchRes = await safeRequest('/telemetry/gps/batch', {
      method: 'POST',
      body: JSON.stringify({ packets: queue }),
    });

    if (batchRes.connected) {
      await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
      return queue.length;
    }

    return 0;
  },

  async submitComplaint({ issueType, comments, scheduleId }) {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      throw new Error('Please log in before submitting a report.');
    }

    const { data, error } = await supabase
      .from('complaint')
      .insert({
        account_id: user.id,
        schedule_id: scheduleId || null,
        issue_type: issueType,
        comments: comments?.trim() || null,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async submitIssueReport({ stopCode, description }) {
    return safeRequest('/trips/report-issue', {
      method: 'POST',
      body: JSON.stringify({
        stopCode,
        description,
        reportedAt: new Date().toISOString(),
      }),
    });
  },
};
