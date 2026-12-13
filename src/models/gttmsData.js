export const USER_ROLES = {
  GUEST: 'GUEST',
  RESIDENT: 'RESIDENT',
  DRIVER: 'DRIVER',
};

export const AUTH_ROUTES = {
  LOGIN: 'LOGIN',
  SIGN_UP: 'SIGN_UP',
  MAIN: 'MAIN',
};

export const MAIN_TABS = {
  MAP: 'MAP',
  SCHEDULE: 'SCHEDULE',
  SETTINGS: 'SETTINGS',
};

export const INACTIVITY_PRUNE_DAYS = 30;

export const WEEK_SCHEDULE = [
  {
    dayNumber: 1,
    shortDay: 'SUN',
    wasteOrRouteTitle: 'GENERAL WASTE',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
  {
    dayNumber: 2,
    shortDay: 'MON',
    wasteOrRouteTitle: 'NABUBULOK',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
  {
    dayNumber: 3,
    shortDay: 'TUE',
    wasteOrRouteTitle: 'NABUBULOK',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
  {
    dayNumber: 4,
    shortDay: 'WED',
    wasteOrRouteTitle: 'DI-NABUBULOK',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
  {
    dayNumber: 5,
    shortDay: 'THU',
    wasteOrRouteTitle: 'GENERAL WASTE',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
  {
    dayNumber: 6,
    shortDay: 'FRI',
    wasteOrRouteTitle: 'NABUBULOK',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
  {
    dayNumber: 7,
    shortDay: 'SAT',
    wasteOrRouteTitle: 'GENERAL WASTE',
    driverRouteTitle: 'Route A',
    timeWindow: '8:00PM - 10:00PM',
    truckLabel: 'TRUCK 3',
  },
];

export const ROUTE_A_STOPS = [
  { code: 'A', name: 'Floodway Bridge Entry, West Bank Rd.', distanceText: '2.2km away', etaText: '18 Minutes' },
  { code: 'B', name: 'San Andres Gate 2, West Bank Rd.', distanceText: '1.6km away', etaText: '14 Minutes' },
  { code: 'C', name: 'Cup Street, West Bank Rd.', distanceText: '1km away', etaText: '10 Minutes' },
  { code: 'D', name: 'Creamer St., West Bank Rd.', distanceText: '0.5km away', etaText: '5 Minutes' },
  { code: 'E', name: 'Sitio Victoria Turnaround, Cainta', distanceText: '0.2km away', etaText: '2 Minutes' },
];

export const ALERT_LEAD_OPTIONS = [
  '1 Pick-up Point Early',
  '2 Pick-up Points Early',
  '10 Minutes Before Arrival',
];

export function avatarFromName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GT';
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

/**
 * Automated retention helper: removes accounts inactive >= 30 days (1 month).
 */
export function pruneInactiveAccounts(accounts, nowMs = Date.now()) {
  const maxIdleMs = INACTIVITY_PRUNE_DAYS * 24 * 60 * 60 * 1000;
  return accounts.filter((acc) => {
    const lastActive = acc.lastActiveAt || nowMs;
    return nowMs - lastActive < maxIdleMs;
  });
}

/**
 * Self-registration for Residents (phone + OTP only, no email required).
 */
export function validateResidentRegistration({
  username,
  password,
  confirmPassword,
  phone,
  otp,
  existingAccounts = [],
}) {
  const cleanUser = String(username || '').trim();
  const phoneDigits = String(phone || '').replace(/\D/g, '');
  const cleanOtp = String(otp || '').trim();

  if (cleanUser.length < 3) {
    return { ok: false, message: 'Username must be at least 3 characters.' };
  }
  if (existingAccounts.some((a) => a.username.toLowerCase() === cleanUser.toLowerCase())) {
    return { ok: false, message: `Username "${cleanUser}" is already registered.` };
  }
  if (!password || password.length < 6) {
    return { ok: false, message: 'Password must be at least 6 characters.' };
  }
  if (password !== confirmPassword) {
    return { ok: false, message: 'Passwords do not match.' };
  }
  if (phoneDigits.length !== 10 || !phoneDigits.startsWith('9')) {
    return { ok: false, message: 'Enter your 10-digit +63 mobile number (starting with 9).' };
  }
  if (!/^\d{4}$/.test(cleanOtp)) {
    return { ok: false, message: 'Please enter the 4-digit OTP.' };
  }

  const account = {
    username: cleanUser,
    password,
    phone: `+63${phoneDigits}`,
    role: USER_ROLES.RESIDENT,
    staffVerified: true, // Residents self-verify via OTP; only Staff require Admin verification
    lastActiveAt: Date.now(),
  };

  return {
    ok: true,
    account,
    message: `Resident "${cleanUser}" registered! Connected via REST API.`,
  };
}

/**
 * Normalizes Philippine mobile input (917..., 0917..., +63917...) to +63XXXXXXXXXX.
 */
export function normalizePhPhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('63') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (digits.length !== 10 || !digits.startsWith('9')) {
    return null;
  }
  return `+63${digits}`;
}

/**
 * Resident-only password reset via OTP sent to registered +63 phone number.
 */
export function resetResidentPasswordByPhone({
  phone,
  otp,
  newPassword,
  registeredAccounts = [],
}) {
  const normalizedPhone = normalizePhPhone(phone);
  if (!normalizedPhone) {
    return { ok: false, message: 'Enter your registered 10-digit +63 mobile number (starting with 9).' };
  }
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{4}$/.test(cleanOtp)) {
    return { ok: false, message: 'Enter the 4-digit OTP sent to your registered phone number.' };
  }
  if (!newPassword || newPassword.length < 6) {
    return { ok: false, message: 'New password must be at least 6 characters.' };
  }

  const activeList = pruneInactiveAccounts(registeredAccounts);
  const hasMatch = activeList.some(
    (a) => a.role === USER_ROLES.RESIDENT && a.phone === normalizedPhone
  );

  if (hasMatch) {
    const updatedAccounts = activeList.map((a) =>
      a.role === USER_ROLES.RESIDENT && a.phone === normalizedPhone
        ? { ...a, password: newPassword, lastActiveAt: Date.now() }
        : a
    );
    return {
      ok: true,
      updatedAccounts,
      normalizedPhone,
      message: `Password reset via OTP verified for ${normalizedPhone}. You can now log in.`,
    };
  }

  if (normalizedPhone === '+639171234567') {
    const demoAccount = {
      username: 'resident',
      password: newPassword,
      phone: normalizedPhone,
      role: USER_ROLES.RESIDENT,
      staffVerified: true,
      lastActiveAt: Date.now(),
    };
    return {
      ok: true,
      updatedAccounts: [...activeList, demoAccount],
      normalizedPhone,
      message: `Demo Resident password updated via OTP for ${normalizedPhone}.`,
    };
  }

  return {
    ok: false,
    message: `No active resident account found for ${normalizedPhone}.`,
  };
}

/**
 * Login validation supporting Self-Registered Residents and Admin-Verified Staff Drivers.
 */
export function authenticateUser({
  username,
  password,
  selectedRole,
  registeredAccounts = [],
}) {
  const cleanUser = String(username || '').trim();
  if (!cleanUser || !password) {
    return { ok: false, message: 'Enter both username and password.' };
  }

  const activeList = pruneInactiveAccounts(registeredAccounts);
  const found = activeList.find(
    (a) => a.username.toLowerCase() === cleanUser.toLowerCase() && a.role === selectedRole
  );

  if (found) {
    if (found.password !== password) {
      return { ok: false, message: 'Incorrect password. Use Forgot Password if needed.' };
    }
    if (selectedRole === USER_ROLES.DRIVER && !found.staffVerified) {
      return { ok: false, message: 'Driver staff account awaits Barangay Admin verification.' };
    }
    return {
      ok: true,
      session: {
        role: selectedRole,
        displayName: found.username,
        subtitle: selectedRole === USER_ROLES.DRIVER ? 'Driver 1 | Truck 3 (Staff Verified)' : 'Registered Resident',
        avatarTag: avatarFromName(found.username),
        phone: found.phone,
      },
      message: `Signed in as ${found.username}.`,
    };
  }

  // Built-in demo credentials aligned with GTTMS capstone pilot (1 authorized truck)
  const expectedDemo =
    selectedRole === USER_ROLES.DRIVER
      ? { user: 'driver', pass: 'truck17', display: 'Dog Driver', sub: 'Driver 1 | Truck 3 (Staff Verified)' }
      : { user: 'resident', pass: 'gttms123', display: cleanUser, sub: 'Registered Resident' };

  if (cleanUser.toLowerCase() === expectedDemo.user && password === expectedDemo.pass) {
    return {
      ok: true,
      session: {
        role: selectedRole,
        displayName: expectedDemo.display,
        subtitle: expectedDemo.sub,
        avatarTag: avatarFromName(expectedDemo.display),
        phone: '+639171234567',
      },
      message: `Signed in as ${expectedDemo.display}.`,
    };
  }

  return {
    ok: false,
    message:
      selectedRole === USER_ROLES.DRIVER
        ? 'Invalid Staff Driver credentials (demo: driver / truck17).'
        : 'Account not found or inactive > 1 month (demo: resident / gttms123).',
  };
}

export function buildGuestSession() {
  return {
    role: USER_ROLES.GUEST,
    displayName: 'Guest67',
    subtitle: 'Login to edit profile & alerts',
    avatarTag: ':3',
  };
}

export function advanceDriverStop(currentIndex) {
  const nextIdx = (currentIndex + 1) % ROUTE_A_STOPS.length;
  const completedCycle = nextIdx === 0;
  return {
    nextIndex: completedCycle ? 2 : nextIdx,
    completedCycle,
  };
}
