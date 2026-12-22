import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

// REST API connection
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://api.gttms-cainta.local/v1';

const OFFLINE_QUEUE_KEY = '@gttms_offline_telemetry_queue';

// Route A database ID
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

    return {
      connected: true,
      data,
    };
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

// GET PICKUP SPOTS WITH REAL LATITUDE AND LONGITUDE
async function getPickupSpots(routeId = DEFAULT_ROUTE_ID) {
  const { data, error } = await supabase.rpc(
    'get_pickup_spots_with_coordinates',
    {
      p_route_id: routeId,
    }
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

  return {
    ...assignment,
    truck,
  };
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

  // IMPORTANT:
  // Do not use .select() here.
  // The driver only needs INSERT permission.
  // Returning the inserted row would require SELECT permission.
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

  return {
    synced: true,
  };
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
    const [route, pickupSpots, schedules, assignedTruck] =
      await Promise.all([
        getRouteDetails(routeId),
        getPickupSpots(routeId),
        getRouteSchedule(routeId),
        getAssignedTruck(routeId),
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
        route,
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
  getPickupSpots,
  getRouteSchedule,
  getAssignedTruck,
  getRouteData,
  sendDriverGps,
  getLiveTrucks,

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
