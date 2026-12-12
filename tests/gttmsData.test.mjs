import test from 'node:test';
import assert from 'node:assert/strict';

import {
  USER_ROLES,
  INACTIVITY_PRUNE_DAYS,
  ROUTE_A_STOPS,
  WEEK_SCHEDULE,
  avatarFromName,
  pruneInactiveAccounts,
  validateResidentRegistration,
  authenticateUser,
  buildGuestSession,
  advanceDriverStop,
} from '../src/models/gttmsData.js';

test('validateResidentRegistration registers valid resident with normalized +63 phone', () => {
  const res = validateResidentRegistration({
    username: 'JuanDelaCruz',
    password: 'password123',
    confirmPassword: 'password123',
    phone: '9171234567',
    email: 'juan@cainta.ph',
    otp: '1234',
    existingAccounts: [],
  });

  assert.equal(res.ok, true);
  assert.equal(res.account.role, USER_ROLES.RESIDENT);
  assert.equal(res.account.staffVerified, true);
  assert.equal(res.account.phone, '+639171234567');
  assert.equal(res.account.email, 'juan@cainta.ph');
});

test('validateResidentRegistration rejects duplicate, mismatched password, bad phone, or bad OTP', () => {
  const existing = [{ username: 'miho', role: USER_ROLES.RESIDENT }];

  assert.equal(
    validateResidentRegistration({
      username: 'Miho',
      password: 'password123',
      confirmPassword: 'password123',
      phone: '9171234567',
      otp: '1234',
      existingAccounts: existing,
    }).ok,
    false
  );

  assert.equal(
    validateResidentRegistration({
      username: 'maria',
      password: 'password123',
      confirmPassword: 'different',
      phone: '9171234567',
      otp: '1234',
    }).ok,
    false
  );

  assert.equal(
    validateResidentRegistration({
      username: 'maria',
      password: 'password123',
      confirmPassword: 'password123',
      phone: '08171234567',
      otp: '1234',
    }).ok,
    false
  );

  assert.equal(
    validateResidentRegistration({
      username: 'maria',
      password: 'password123',
      confirmPassword: 'password123',
      phone: '9171234567',
      otp: '12',
    }).ok,
    false
  );
});

test('pruneInactiveAccounts removes accounts inactive for 30 days or more', () => {
  const now = 1_800_000_000_000;
  const dayMs = 24 * 60 * 60 * 1000;

  const accounts = [
    { username: 'activeUser', lastActiveAt: now - 5 * dayMs },
    { username: 'boundaryInactive', lastActiveAt: now - INACTIVITY_PRUNE_DAYS * dayMs },
    { username: 'oldUser', lastActiveAt: now - 45 * dayMs },
  ];

  const kept = pruneInactiveAccounts(accounts, now);
  assert.deepEqual(
    kept.map((a) => a.username),
    ['activeUser']
  );
});

test('authenticateUser supports demo Resident/Driver and enforces Staff-only verification & 1-month retention', () => {
  const demoDriver = authenticateUser({
    username: 'driver',
    password: 'truck17',
    selectedRole: USER_ROLES.DRIVER,
  });
  assert.equal(demoDriver.ok, true);
  assert.equal(demoDriver.session.role, USER_ROLES.DRIVER);
  assert.equal(demoDriver.session.displayName, 'Dog Driver');

  const demoResident = authenticateUser({
    username: 'resident',
    password: 'gttms123',
    selectedRole: USER_ROLES.RESIDENT,
  });
  assert.equal(demoResident.ok, true);
  assert.equal(demoResident.session.role, USER_ROLES.RESIDENT);

  const unverifiedDriver = authenticateUser({
    username: 'staff2',
    password: 'secret123',
    selectedRole: USER_ROLES.DRIVER,
    registeredAccounts: [
      {
        username: 'staff2',
        password: 'secret123',
        role: USER_ROLES.DRIVER,
        staffVerified: false,
        lastActiveAt: Date.now(),
      },
    ],
  });
  assert.equal(unverifiedDriver.ok, false);
  assert.match(unverifiedDriver.message, /Admin verification/i);

  const staleResident = authenticateUser({
    username: 'oldres',
    password: 'secret123',
    selectedRole: USER_ROLES.RESIDENT,
    registeredAccounts: [
      {
        username: 'oldres',
        password: 'secret123',
        role: USER_ROLES.RESIDENT,
        staffVerified: true,
        lastActiveAt: Date.now() - 35 * 24 * 60 * 60 * 1000,
      },
    ],
  });
  assert.equal(staleResident.ok, false);
});

test('advanceDriverStop, buildGuestSession, avatarFromName, and schedule constants work properly', () => {
  assert.equal(WEEK_SCHEDULE.length, 7);
  assert.equal(ROUTE_A_STOPS.length, 5);

  const guest = buildGuestSession();
  assert.equal(guest.role, USER_ROLES.GUEST);
  assert.equal(guest.displayName, 'Guest67');

  assert.equal(avatarFromName('Dog Driver'), 'DD');
  assert.equal(avatarFromName('Miho'), 'MI');
  assert.equal(avatarFromName(''), 'GT');

  assert.deepEqual(advanceDriverStop(2), { nextIndex: 3, completedCycle: false });
  assert.deepEqual(advanceDriverStop(4), { nextIndex: 2, completedCycle: true });
});
