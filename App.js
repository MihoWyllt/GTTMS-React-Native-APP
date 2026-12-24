import { supabase } from './src/lib/supabase';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Modal,
  TouchableOpacity,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

import { testSupabaseConnection } from './src/lib/testConnection';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  ALERT_LEAD_OPTIONS,
  AUTH_ROUTES,
  MAIN_TABS,
  USER_ROLES,
  WEEK_SCHEDULE,
  authenticateUser,
  avatarFromName,
  buildGuestSession,
  resetResidentPasswordByPhone,
  validateResidentRegistration,
} from './src/models/gttmsData';

import { gttmsApi } from './src/services/apiClient';
import {
  LoginScreen,
  SignUpScreen,
} from './src/screens/AuthScreens';
import { MapScreen } from './src/screens/MapScreen';
import { ScheduleScreen } from './src/screens/ScheduleScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { MyLocationScreen } from './src/screens/MyLocationScreen';
import { ProfileSettingsScreen } from './src/screens/ProfileSettingsScreen';
import { GttmsBottomNavBar } from './src/components/GttmsComponents';
import { COLORS } from './src/theme/colors';

const INITIAL_STATE = {
  authRoute: AUTH_ROUTES.LOGIN,
  userRole: USER_ROLES.GUEST,
  activeTab: MAIN_TABS.MAP,
  loginRoleSelection: USER_ROLES.RESIDENT,
  displayName: 'Guest67',
  subtitle: 'Login to edit profile & alerts',
  avatarTag: ':3',
  selectedDayIndex: new Date().getDay(),
  isMapSheetExpanded: true,
  isRouteStarted: false,
  isCollectionPaused: false,
  activeTripId: null,
  currentStopIndex: 2,
  truckFillPercent: 50,
  telemetryQueueNote: '',
  pushNotificationsEnabled: true,
  smsNotificationsEnabled: false,
  alertLeadOption: ALERT_LEAD_OPTIONS[0],
  shareLocationDuringCollection: true,
  keepScreenOnDuringCollection: true,
  ttsPromptOnNextStop: false,
  scheduleChangesAlert: true,
  darkModeEnabled: false,
  language: 'English',
};

const getLocalDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const formatCollectionDate = (date) => {
  return date.toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

const getCollectionSchedule = (date) => {
  const dayNumber = date.getDay() + 1;

  return WEEK_SCHEDULE.find(
    (schedule) => schedule.dayNumber === dayNumber
  );
};

export default function App() {
  const [registeredAccounts, setRegisteredAccounts] = useState([]);
  const [isDemoResident, setIsDemoResident] = useState(false);
  const [showMyLocation, setShowMyLocation] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);

  const [uiState, setUiState] = useState(INITIAL_STATE);
  const [languageReady, setLanguageReady] = useState(false);

  // Load the saved language when the app starts.
  useEffect(() => {
    const loadLanguage = async () => {
      try {
        const savedLanguage = await AsyncStorage.getItem(
          '@gttms_language'
        );

        if (savedLanguage === 'English' || savedLanguage === 'Tagalog') {
          setUiState((prev) => ({
            ...prev,
            language: savedLanguage,
          }));
        }
      } catch (error) {
        console.log('LANGUAGE LOAD ERROR:', error);
      } finally {
        setLanguageReady(true);
      }
    };

    loadLanguage();
  }, []);

  // Save the language whenever the user changes it.
  useEffect(() => {
    if (!languageReady) return;

    AsyncStorage.setItem(
      '@gttms_language',
      uiState.language
    ).catch((error) => {
      console.log('LANGUAGE SAVE ERROR:', error);
    });
  }, [uiState.language, languageReady]);

  const handleSelectLanguage = (language) => {
    if (language !== 'English' && language !== 'Tagalog') return;

    setUiState((prev) => ({
      ...prev,
      language,
    }));
  };

  const [reminderQueue, setReminderQueue] = useState([]);
  const [isDismissingReminder, setIsDismissingReminder] = useState(false);
  const [remindersReady, setRemindersReady] = useState(false);

  // Test Supabase connection.
  useEffect(() => {
    testSupabaseConnection();
  }, []);

  // --------------------------------------------------
  // DRIVER LIVE GPS BROADCAST
  // --------------------------------------------------

  useEffect(() => {
    const tripId = uiState.activeTripId;

    const shouldBroadcast =
      uiState.authRoute === AUTH_ROUTES.MAIN &&
      uiState.userRole === USER_ROLES.DRIVER &&
      uiState.isRouteStarted &&
      !!tripId &&
      uiState.shareLocationDuringCollection;

    if (!shouldBroadcast) {
      return;
    }

    let cancelled = false;
    let locationSubscription = null;
    let uploadInProgress = false;
    let hasReportedSuccess = false;
    let successfulUploadCount = 0;
    let lastSuccessfulUploadAt = null;

    const uploadLocation = async (location, source) => {
      if (cancelled || uploadInProgress) return;

      const coordinates = location?.coords;

      if (
        !coordinates ||
        !Number.isFinite(coordinates.latitude) ||
        !Number.isFinite(coordinates.longitude)
      ) {
        console.log('DRIVER GPS: Invalid coordinates ignored.');
        return;
      }

      uploadInProgress = true;

      try {
        const uploadStartedAt = Date.now();

        console.log('DRIVER GPS: Uploading location.', {
          tripId,
          source,
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          accuracy: coordinates.accuracy,
        });

        await gttmsApi.sendDriverGps({
          tripId,
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          speed: coordinates.speed,
          bearing: coordinates.heading,
        });

        if (cancelled) return;

        successfulUploadCount += 1;
        lastSuccessfulUploadAt = Date.now();

        console.log('DRIVER GPS: Upload successful.', {
          tripId,
          uploadNumber: successfulUploadCount,
          source,
          uploadDurationMs: lastSuccessfulUploadAt - uploadStartedAt,
          recordedAt: new Date(lastSuccessfulUploadAt).toISOString(),
        });

        if (!hasReportedSuccess) {
          hasReportedSuccess = true;
          console.log('DRIVER GPS: First location uploaded.');
        }

        setUiState((prev) => ({
          ...prev,
          telemetryQueueNote: prev.isCollectionPaused
            ? 'Collection paused. GPS broadcasting active.'
            : 'GPS broadcasting active',
        }));
      } catch (error) {
        console.log(
          'DRIVER GPS UPLOAD ERROR:',
          error?.message || error
        );

        if (!cancelled) {
          setUiState((prev) => ({
            ...prev,
            telemetryQueueNote:
              `GPS upload failed: ${error?.message || 'Unknown error'}`,
          }));
        }
      } finally {
        uploadInProgress = false;
      }
    };

    const startGpsBroadcast = async () => {
      try {
        console.log('DRIVER GPS: Requesting location permission...');

        const { status } =
          await Location.requestForegroundPermissionsAsync();

        if (cancelled) return;

        if (status !== 'granted') {
          setUiState((prev) => ({
            ...prev,
            telemetryQueueNote:
              'Location permission denied. Enable location access to broadcast your truck.',
          }));

          console.log('DRIVER GPS: Permission denied.');
          return;
        }

        console.log(
          'DRIVER GPS: Permission granted. Starting broadcast.',
          tripId
        );

        setUiState((prev) => ({
          ...prev,
          telemetryQueueNote: 'GPS broadcasting...',
        }));

        // Upload one fresh fix immediately instead of waiting for the first watch callback.
        try {
          const initialLocation =
            await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
            });

          if (!cancelled) {
            await uploadLocation(initialLocation, 'initial');
          }
        } catch (error) {
          console.log(
            'DRIVER GPS: Initial location unavailable; waiting for live updates.',
            error?.message || error
          );
        }

        if (cancelled) return;

        locationSubscription =
          await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              timeInterval: 5000,
              // Allow updates even when the truck is stationary.
              distanceInterval: 0,
              mayShowUserSettingsDialog: true,
            },
            async (location) => {
              await uploadLocation(location, 'watch');
            }
          );

        if (cancelled && locationSubscription) {
          locationSubscription.remove();
          locationSubscription = null;
        }

        console.log('DRIVER GPS: Location watcher active.', {
          tripId,
          requestedIntervalMs: 5000,
          distanceIntervalMeters: 0,
        });
      } catch (error) {
        console.log('DRIVER GPS START ERROR:', error);

        if (!cancelled) {
          setUiState((prev) => ({
            ...prev,
            telemetryQueueNote:
              `Unable to start GPS: ${error?.message || 'Unknown error'}`,
          }));
        }
      }
    };

    startGpsBroadcast();

    return () => {
      cancelled = true;

      if (locationSubscription) {
        locationSubscription.remove();
        locationSubscription = null;
      }

      console.log('DRIVER GPS: Broadcast stopped.', {
        tripId,
        successfulUploads: successfulUploadCount,
        lastSuccessfulUploadAt: lastSuccessfulUploadAt
          ? new Date(lastSuccessfulUploadAt).toISOString()
          : 'No successful uploads',
      });
    };
  }, [
    uiState.authRoute,
    uiState.userRole,
    uiState.isRouteStarted,
    uiState.activeTripId,
    uiState.shareLocationDuringCollection,
  ]);

  // --------------------------------------------------
  // REMINDER STORAGE
  // --------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    const prepareReminders = async () => {
      try {
        const resetKey = '@gttms_collection_reminders_reset_v1';
        const alreadyReset = await AsyncStorage.getItem(resetKey);

        if (alreadyReset !== 'true') {
          const keys = await AsyncStorage.getAllKeys();

          const reminderKeys = keys.filter((key) =>
            key.startsWith('@gttms_collection_reminder:')
          );

          if (reminderKeys.length > 0) {
            await AsyncStorage.multiRemove(reminderKeys);
          }

          await AsyncStorage.setItem(resetKey, 'true');

          console.log(
            'GTTMS REMINDERS: OLD DISMISSALS CLEARED'
          );
        }

        console.log('GTTMS REMINDERS: STORAGE READY');
      } catch (error) {
        console.log('GTTMS REMINDER STORAGE ERROR:', error);
      } finally {
        if (!cancelled) {
          setRemindersReady(true);
        }
      }
    };

    prepareReminders();

    return () => {
      cancelled = true;
    };
  }, []);

  // Check collection reminders for residents.
  useEffect(() => {
    let cancelled = false;

    const loadCollectionReminders = async () => {
      setReminderQueue([]);

      if (!remindersReady) {
        return;
      }

      if (
        uiState.authRoute !== AUTH_ROUTES.MAIN ||
        uiState.userRole !== USER_ROLES.RESIDENT
      ) {
        console.log('GTTMS REMINDERS: Not a resident session.');
        return;
      }

      try {
        const today = new Date();

        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);

        const candidates = [
          {
            date: today,
            type: 'COLLECTION_DAY',
            heading: "Today's Collection",
            description: 'Your garbage collection is scheduled for today.',
          },
          {
            date: tomorrow,
            type: 'ONE_DAY_BEFORE',
            heading: 'Collection Tomorrow',
            description: 'Your garbage collection is scheduled for tomorrow.',
          },
        ];

        const pendingReminders = [];

        for (const candidate of candidates) {
          const schedule = getCollectionSchedule(candidate.date);

          if (!schedule) {
            continue;
          }

          const dateKey = getLocalDateKey(candidate.date);

          const storageKey =
            `@gttms_collection_reminder:${uiState.displayName}:${dateKey}:${candidate.type}`;

          const dismissed = await AsyncStorage.getItem(storageKey);

          console.log(
            `GTTMS REMINDER CHECK: ${candidate.type} | ${dateKey} | Dismissed: ${dismissed}`
          );

          if (dismissed !== 'true') {
            pendingReminders.push({
              ...candidate,
              schedule,
              dateKey,
              storageKey,
            });
          }
        }

        if (!cancelled) {
          console.log(
            'GTTMS REMINDERS FOUND:',
            pendingReminders.length
          );

          setReminderQueue(pendingReminders);
        }
      } catch (error) {
        console.log('GTTMS REMINDER CHECK ERROR:', error);
      }
    };

    loadCollectionReminders();

    return () => {
      cancelled = true;
    };
  }, [
    remindersReady,
    uiState.authRoute,
    uiState.userRole,
    uiState.displayName,
  ]);

  // Dismiss current reminder and save it permanently.
  const handleDismissReminder = async () => {
    if (isDismissingReminder || reminderQueue.length === 0) {
      return;
    }

    setIsDismissingReminder(true);

    const currentReminder = reminderQueue[0];

    try {
      await AsyncStorage.setItem(
        currentReminder.storageKey,
        'true'
      );

      console.log(
        'GTTMS REMINDER DISMISSED:',
        currentReminder.storageKey
      );

      setReminderQueue((prev) => prev.slice(1));
    } catch (error) {
      console.log('GTTMS REMINDER SAVE ERROR:', error);
    } finally {
      setIsDismissingReminder(false);
    }
  };

  // --------------------------------------------------
  // LOGIN
  // --------------------------------------------------

  const handleLoginSubmit = async (
    username,
    password,
    role
  ) => {
    let auth;
    let demoResidentLogin = false;

    const cleanUsername = String(username || '').trim().toLowerCase();

    // DRIVER LOGIN: Supabase authentication.
    if (role === USER_ROLES.DRIVER) {
      if (cleanUsername !== 'driver' || password !== 'truck17') {
        return {
          ok: false,
          message: 'Invalid Staff Driver credentials.',
        };
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: 'driver17@gttms.com',
          password,
        });

        if (error || !data?.user) {
          console.log('DRIVER AUTH ERROR:', error?.message);

          return {
            ok: false,
            message: 'Driver authentication failed. Please try again.',
          };
        }

        const { data: driverAccount, error: accountError } =
          await supabase
            .from('account')
            .select('account_id, full_name, role, status')
            .eq('auth_user_id', data.user.id)
            .eq('role', 'driver')
            .eq('status', 'verified')
            .maybeSingle();

        if (accountError || !driverAccount) {
          await supabase.auth.signOut();

          console.log('DRIVER ACCOUNT CHECK:', accountError);

          return {
            ok: false,
            message: 'No verified driver account is linked to this login.',
          };
        }

        console.log('DRIVER AUTH SUCCESS:', driverAccount.full_name);

        auth = {
          ok: true,
          session: {
            role: USER_ROLES.DRIVER,
            displayName: driverAccount.full_name,
            subtitle: 'Driver | Truck 17',
            avatarTag: avatarFromName(driverAccount.full_name),
          },
          message: `Signed in as ${driverAccount.full_name}.`,
        };
      } catch (error) {
        console.log('DRIVER LOGIN ERROR:', error);

        return {
          ok: false,
          message: 'Unable to connect to Supabase.',
        };
      }
    }

    // DEMO RESIDENT: Local authentication only.
    else if (
      role === USER_ROLES.RESIDENT &&
      cleanUsername === 'resident'
    ) {
      try {
        await supabase.auth.signOut();
      } catch (error) {
        console.log('DEMO SESSION CLEANUP ERROR:', error);
      }

      auth = authenticateUser({
        username: cleanUsername,
        password,
        selectedRole: role,
        registeredAccounts,
      });

      if (!auth.ok) {
        return auth;
      }

      demoResidentLogin = true;

      console.log('DEMO RESIDENT AUTH SUCCESS');
    }

    // TEST RESIDENT: Existing Supabase account.
    else if (
      role === USER_ROLES.RESIDENT &&
      cleanUsername === 'yani123'
    ) {
      try {
        await supabase.auth.signOut();

        const { data, error } = await supabase.auth.signInWithPassword({
          email: 'ianmasilang123@gmail.com',
          password,
        });

        if (error || !data?.user) {
          console.log('TEST RESIDENT AUTH ERROR:', error?.message);

          return {
            ok: false,
            message:
              error?.message || 'Test Resident authentication failed.',
          };
        }

        const { data: residentAccount, error: accountError } =
          await supabase
            .from('account')
            .select('account_id, full_name, role, status')
            .eq('auth_user_id', data.user.id)
            .eq('role', 'resident')
            .maybeSingle();

        if (accountError || !residentAccount) {
          await supabase.auth.signOut();

          console.log('TEST RESIDENT ACCOUNT CHECK:', accountError);

          return {
            ok: false,
            message:
              accountError?.message ||
              'Your Supabase login is not linked to a resident account.',
          };
        }

        console.log(
          'TEST RESIDENT AUTH SUCCESS:',
          residentAccount.full_name,
          residentAccount.status
        );

        auth = {
          ok: true,
          session: {
            role: USER_ROLES.RESIDENT,
            displayName: residentAccount.full_name || 'Resident',
            subtitle: 'Registered Resident',
            avatarTag: avatarFromName(
              residentAccount.full_name || 'Resident'
            ),
          },
          message: 'Signed in to your Supabase test resident account.',
        };

        demoResidentLogin = false;
      } catch (error) {
        console.log('TEST RESIDENT LOGIN ERROR:', error);

        return {
          ok: false,
          message:
            error?.message || 'Unable to connect to Supabase.',
        };
      }
    }

    // Other local resident accounts.
    else {
      try {
        await supabase.auth.signOut();
      } catch (error) {
        console.log('LOCAL SESSION CLEANUP ERROR:', error);
      }

      auth = authenticateUser({
        username,
        password,
        selectedRole: role,
        registeredAccounts,
      });

      if (!auth.ok) {
        return auth;
      }

      demoResidentLogin =
        auth.session.role === USER_ROLES.RESIDENT;
    }

    setIsDemoResident(demoResidentLogin);
    setShowMyLocation(false);
    setShowProfileSettings(false);

    setUiState((prev) => ({
      ...prev,
      authRoute: AUTH_ROUTES.MAIN,
      userRole: auth.session.role,
      activeTab: MAIN_TABS.MAP,
      displayName: auth.session.displayName,
      subtitle: auth.session.subtitle,
      avatarTag: auth.session.avatarTag,
      isMapSheetExpanded: true,
      isRouteStarted: false,
      isCollectionPaused: false,
      activeTripId: null,
      telemetryQueueNote: '',
    }));

    return auth;
  };

  // Reset resident password.
  const handleResetResidentPassword = ({
    phone,
    otp,
    newPassword,
  }) => {
    const res = resetResidentPasswordByPhone({
      phone,
      otp,
      newPassword,
      registeredAccounts,
    });

    if (res.ok) {
      setRegisteredAccounts(res.updatedAccounts);
    }

    return res;
  };

  // --------------------------------------------------
  // GUEST LOGIN
  // --------------------------------------------------

  const handleContinueAsGuest = async () => {
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.log('GUEST SESSION CLEANUP ERROR:', error);
    }

    const guest = buildGuestSession();

    setIsDemoResident(false);
    setShowMyLocation(false);
    setShowProfileSettings(false);

    setUiState((prev) => ({
      ...prev,
      authRoute: AUTH_ROUTES.MAIN,
      userRole: guest.role,
      activeTab: MAIN_TABS.MAP,
      displayName: guest.displayName,
      subtitle: guest.subtitle,
      avatarTag: guest.avatarTag,
      isMapSheetExpanded: true,
      isRouteStarted: false,
      isCollectionPaused: false,
      activeTripId: null,
      telemetryQueueNote: '',
    }));
  };

  // --------------------------------------------------
  // RESIDENT REGISTRATION
  // --------------------------------------------------

  const handleSignUpComplete = (form) => {
    const reg = validateResidentRegistration({
      ...form,
      existingAccounts: registeredAccounts,
    });

    if (reg.ok) {
      setRegisteredAccounts((prev) => [
        ...prev,
        reg.account,
      ]);

      setIsDemoResident(true);
      setShowMyLocation(false);
      setShowProfileSettings(false);

      setUiState((prev) => ({
        ...prev,
        authRoute: AUTH_ROUTES.MAIN,
        userRole: USER_ROLES.RESIDENT,
        activeTab: MAIN_TABS.MAP,
        displayName: reg.account.username,
        subtitle: 'Registered Resident',
        avatarTag: avatarFromName(reg.account.username),
        isMapSheetExpanded: true,
        isRouteStarted: false,
        isCollectionPaused: false,
        activeTripId: null,
        telemetryQueueNote: '',
      }));
    }

    return reg;
  };

  // --------------------------------------------------
  // MY LOCATION / PROFILE SETTINGS NAVIGATION
  // --------------------------------------------------

  const handleOpenMyLocation = () => {
    setShowProfileSettings(false);
    setShowMyLocation(true);
  };

  const handleBackFromMyLocation = () => {
    setShowMyLocation(false);
  };

  const handleOpenProfileSettings = () => {
    setShowProfileSettings(true);
  };

  const handleBackFromProfileSettings = () => {
    setShowProfileSettings(false);
  };

  // --------------------------------------------------
  // LOGOUT / RETURN TO LOGIN
  // --------------------------------------------------

  const handleReturnToLogin = async () => {
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.log('LOGOUT ERROR:', error);
    }

    setIsDemoResident(false);
    setShowMyLocation(false);
    setShowProfileSettings(false);

    setUiState({
      ...INITIAL_STATE,
      darkModeEnabled: uiState.darkModeEnabled,
    });
  };

  // --------------------------------------------------
  // START DRIVER ROUTE
  // --------------------------------------------------

  const handleStartRoute = async () => {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      console.log('START ROUTE AUTH USER:', user?.id);
      console.log('START ROUTE AUTH ERROR:', authError);

      console.log('STARTING ROUTE FOR TRUCK 17...');

      const { data: existingTrip, error: checkError } =
        await supabase
          .from('trip')
          .select('trip_id, assignment_id, start_time')
          .eq('assignment_id', 3)
          .is('end_time', null)
          .maybeSingle();

      if (checkError) throw checkError;

      let trip = existingTrip;

      if (!trip) {
        const { data, error } = await supabase
          .from('trip')
          .insert({
            assignment_id: 3,
            round_trip_no: 1,
          })
          .select('trip_id, assignment_id, start_time')
          .single();

        if (error) throw error;

        trip = data;
      }

      console.log('ACTIVE TRIP:', trip);

      setUiState((prev) => ({
        ...prev,
        isRouteStarted: true,
        isCollectionPaused: false,
        activeTripId: trip.trip_id,
        telemetryQueueNote: 'Trip started successfully',
      }));
    } catch (error) {
      console.log('START ROUTE ERROR:', error);

      setUiState((prev) => ({
        ...prev,
        isRouteStarted: false,
        isCollectionPaused: false,
        activeTripId: null,
        telemetryQueueNote:
          error.message || 'Failed to start route',
      }));
    }
  };

  // --------------------------------------------------
  // PAUSE / RESUME COLLECTION
  // --------------------------------------------------

  const handleToggleCollectionPause = async () => {
    if (
      uiState.userRole !== USER_ROLES.DRIVER ||
      !uiState.isRouteStarted ||
      !uiState.activeTripId
    ) {
      console.log(
        'COLLECTION PAUSE: No active driver trip.'
      );
      return;
    }

    const willPause = !uiState.isCollectionPaused;

    // Change only the pause state.
    // The trip, current stop, and GPS broadcast remain active.
    setUiState((prev) => ({
      ...prev,
      isCollectionPaused: willPause,
      telemetryQueueNote: willPause
        ? 'Collection paused. GPS broadcasting remains active.'
        : 'Collection resumed. GPS broadcasting remains active.',
    }));

    console.log(
      willPause
        ? 'COLLECTION PAUSED'
        : 'COLLECTION RESUMED'
    );

    try {
      await gttmsApi.streamDriverTelemetry({
        stopIndex: uiState.currentStopIndex,
        fillPercent: uiState.truckFillPercent,
        event: willPause
          ? 'COLLECTION_PAUSED'
          : 'COLLECTION_RESUMED',
      });

      console.log(
        'COLLECTION PAUSE TELEMETRY SENT:',
        willPause ? 'COLLECTION_PAUSED' : 'COLLECTION_RESUMED'
      );
    } catch (error) {
      console.log(
        'COLLECTION PAUSE TELEMETRY ERROR:',
        error?.message || error
      );

      setUiState((prev) => ({
        ...prev,
        telemetryQueueNote:
          `Collection state changed, but telemetry failed: ${error?.message || 'Unknown error'}`,
      }));
    }
  };

  const statusBarBg =
    uiState.authRoute === AUTH_ROUTES.MAIN
      ? uiState.darkModeEnabled
        ? COLORS.darkBg
        : COLORS.lightBg
      : COLORS.brandBlue;

  const currentReminder = reminderQueue[0];

  // --------------------------------------------------
  // MAIN RENDER
  // --------------------------------------------------

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={[
          styles.safe,
          { backgroundColor: statusBarBg },
        ]}
      >
        <StatusBar
          style={
            uiState.authRoute !== AUTH_ROUTES.MAIN ||
            uiState.darkModeEnabled
              ? 'light'
              : 'dark'
          }
        />

        {uiState.authRoute === AUTH_ROUTES.LOGIN ? (
          <LoginScreen
            selectedRole={uiState.loginRoleSelection}
            onSelectRole={(role) =>
              setUiState((p) => ({
                ...p,
                loginRoleSelection: role,
              }))
            }
            onLoginSubmit={handleLoginSubmit}
            onResetResidentPassword={handleResetResidentPassword}
            onContinueAsGuest={handleContinueAsGuest}
            onGoToSignUp={() =>
              setUiState((p) => ({
                ...p,
                authRoute: AUTH_ROUTES.SIGN_UP,
              }))
            }
          />
        ) : uiState.authRoute === AUTH_ROUTES.SIGN_UP ? (
          <SignUpScreen
            onSignUpComplete={handleSignUpComplete}
            onBackToLogin={() =>
              setUiState((p) => ({
                ...p,
                authRoute: AUTH_ROUTES.LOGIN,
              }))
            }
          />
        ) : (
          <View style={styles.mainShell}>
            <View style={styles.tabBody}>
              {showProfileSettings ? (
                <ProfileSettingsScreen
                  onBack={handleBackFromProfileSettings}
                  darkMode={uiState.darkModeEnabled}
                  isDemoMode={isDemoResident}
                  language={uiState.language}
                />
              ) : showMyLocation ? (
                <MyLocationScreen
                  onBack={handleBackFromMyLocation}
                  darkMode={uiState.darkModeEnabled}
                  isDemoMode={isDemoResident}
                  language={uiState.language}
                />
              ) : uiState.activeTab === MAIN_TABS.MAP ? (
                <MapScreen
                  state={uiState}
                  language={uiState.language}
                  onToggleSheet={() =>
                    setUiState((p) => ({
                      ...p,
                      isMapSheetExpanded: !p.isMapSheetExpanded,
                    }))
                  }
                  onStartRoute={handleStartRoute}
                  onToggleCollectionPause={handleToggleCollectionPause}
                />
              ) : uiState.activeTab === MAIN_TABS.SCHEDULE ? (
                <ScheduleScreen
                  role={uiState.userRole}
                  language={uiState.language}
                  selectedDayIndex={uiState.selectedDayIndex}
                  onSelectDay={(idx) =>
                    setUiState((p) => ({
                      ...p,
                      selectedDayIndex: idx,
                    }))
                  }
                  onViewRouteClick={() =>
                    setUiState((p) => ({
                      ...p,
                      activeTab: MAIN_TABS.MAP,
                      isMapSheetExpanded: true,
                    }))
                  }
                  darkMode={uiState.darkModeEnabled}
                />
              ) : (
                <SettingsScreen
                  state={uiState}
                  language={uiState.language}
                  onSelectLanguage={handleSelectLanguage}
                  onOpenProfileSettings={handleOpenProfileSettings}
                  onEditLocation={handleOpenMyLocation}
                  onEditName={(name) =>
                    setUiState((p) => ({
                      ...p,
                      displayName: name,
                      avatarTag: avatarFromName(name),
                    }))
                  }
                  onTogglePush={(v) =>
                    setUiState((p) => ({
                      ...p,
                      pushNotificationsEnabled: v,
                    }))
                  }
                  onToggleSms={(v) =>
                    setUiState((p) => ({
                      ...p,
                      smsNotificationsEnabled: v,
                    }))
                  }
                  onSelectAlertLead={(opt) =>
                    setUiState((p) => ({
                      ...p,
                      alertLeadOption: opt,
                    }))
                  }
                  onToggleShareLocation={(v) =>
                    setUiState((p) => ({
                      ...p,
                      shareLocationDuringCollection: v,
                    }))
                  }
                  onToggleKeepScreenOn={(v) =>
                    setUiState((p) => ({
                      ...p,
                      keepScreenOnDuringCollection: v,
                    }))
                  }
                  onToggleTts={(v) =>
                    setUiState((p) => ({
                      ...p,
                      ttsPromptOnNextStop: v,
                    }))
                  }
                  onToggleScheduleChanges={(v) =>
                    setUiState((p) => ({
                      ...p,
                      scheduleChangesAlert: v,
                    }))
                  }
                  onToggleDarkMode={(v) =>
                    setUiState((p) => ({
                      ...p,
                      darkModeEnabled: v,
                    }))
                  }
                  onLoginFromGuest={handleReturnToLogin}
                  onSignUpFromGuest={() =>
                    setUiState((p) => ({
                      ...p,
                      authRoute: AUTH_ROUTES.SIGN_UP,
                    }))
                  }
                  onLogoutClick={handleReturnToLogin}
                />
              )}
            </View>

            <GttmsBottomNavBar
              activeTab={uiState.activeTab}
              onTabSelected={(tab) => {
                setShowMyLocation(false);
                setShowProfileSettings(false);

                setUiState((p) => ({
                  ...p,
                  activeTab: tab,
                }));
              }}
              darkMode={uiState.darkModeEnabled}
            />
          </View>
        )}

        {/* COLLECTION REMINDER POP-UP */}
        <Modal
          visible={
            remindersReady &&
            uiState.authRoute === AUTH_ROUTES.MAIN &&
            uiState.userRole === USER_ROLES.RESIDENT &&
            reminderQueue.length > 0
          }
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={handleDismissReminder}
        >
          <View style={styles.modalOverlay}>
            <View
              style={[
                styles.reminderCard,
                uiState.darkModeEnabled && styles.reminderCardDark,
              ]}
            >
              <View style={styles.reminderIconCircle}>
                <Text style={styles.reminderIcon}>🗑️</Text>
              </View>

              <Text style={styles.reminderEyebrow}>
                GTTMS COLLECTION REMINDER
              </Text>

              <Text
                style={[
                  styles.reminderTitle,
                  uiState.darkModeEnabled && styles.textLight,
                ]}
              >
                {currentReminder?.heading || 'Upcoming Collection'}
              </Text>

              <Text
                style={[
                  styles.reminderDescription,
                  uiState.darkModeEnabled && styles.textMuted,
                ]}
              >
                {currentReminder?.description}
              </Text>

              <View
                style={[
                  styles.reminderDetails,
                  uiState.darkModeEnabled && styles.reminderDetailsDark,
                ]}
              >
                <View style={styles.detailRow}>
                  <Text style={styles.detailIcon}>📅</Text>
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>
                      COLLECTION DATE
                    </Text>
                    <Text
                      style={[
                        styles.detailValue,
                        uiState.darkModeEnabled && styles.textLight,
                      ]}
                    >
                      {currentReminder
                        ? formatCollectionDate(currentReminder.date)
                        : ''}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                <View style={styles.detailRow}>
                  <Text style={styles.detailIcon}>🕗</Text>
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>
                      TIME WINDOW
                    </Text>
                    <Text
                      style={[
                        styles.detailValue,
                        uiState.darkModeEnabled && styles.textLight,
                      ]}
                    >
                      {currentReminder?.schedule.timeWindow}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                <View style={styles.detailRow}>
                  <Text style={styles.detailIcon}>📍</Text>
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>ROUTE</Text>
                    <Text
                      style={[
                        styles.detailValue,
                        uiState.darkModeEnabled && styles.textLight,
                      ]}
                    >
                      {currentReminder?.schedule.driverRouteTitle}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                <View style={styles.detailRow}>
                  <Text style={styles.detailIcon}>♻️</Text>
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>WASTE TYPE</Text>
                    <Text
                      style={[
                        styles.detailValue,
                        uiState.darkModeEnabled && styles.textLight,
                      ]}
                    >
                      {currentReminder?.schedule.wasteOrRouteTitle}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailDivider} />

                <View style={styles.detailRow}>
                  <Text style={styles.detailIcon}>🚛</Text>
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>
                      ASSIGNED TRUCK
                    </Text>
                    <Text
                      style={[
                        styles.detailValue,
                        uiState.darkModeEnabled && styles.textLight,
                      ]}
                    >
                      {currentReminder?.schedule.truckLabel}
                    </Text>
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={styles.reminderButton}
                onPress={handleDismissReminder}
                activeOpacity={0.85}
                disabled={isDismissingReminder}
              >
                <Text style={styles.reminderButtonText}>
                  {isDismissingReminder ? 'Please wait...' : 'Got it!'}
                </Text>
              </TouchableOpacity>

              {reminderQueue.length > 1 && (
                <Text
                  style={[
                    styles.moreRemindersText,
                    uiState.darkModeEnabled && styles.textMuted,
                  ]}
                >
                  {reminderQueue.length - 1} more reminder waiting
                </Text>
              )}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  mainShell: {
    flex: 1,
  },
  tabBody: {
    flex: 1,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  reminderCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 25,
    padding: 24,
    alignItems: 'center',
    elevation: 12,
  },
  reminderCardDark: {
    backgroundColor: '#202B3A',
  },
  reminderIconCircle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#E8F5EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  reminderIcon: {
    fontSize: 32,
  },
  reminderEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#27834B',
    marginBottom: 8,
  },
  reminderTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: '#172B22',
    textAlign: 'center',
    marginBottom: 8,
  },
  reminderDescription: {
    fontSize: 13,
    color: '#66736B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  reminderDetails: {
    width: '100%',
    backgroundColor: '#F4F8F5',
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 5,
    marginBottom: 20,
  },
  reminderDetailsDark: {
    backgroundColor: '#29394A',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },
  detailIcon: {
    fontSize: 19,
    width: 34,
  },
  detailTextContainer: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#829087',
    marginBottom: 3,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#20352A',
  },
  detailDivider: {
    height: 1,
    backgroundColor: '#DDE8DF',
  },
  reminderButton: {
    width: '100%',
    backgroundColor: '#27834B',
    borderRadius: 13,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  moreRemindersText: {
    marginTop: 12,
    fontSize: 11,
    color: '#7A8980',
  },
  textLight: {
    color: '#FFFFFF',
  },
  textMuted: {
    color: '#B7C4BE',
  },
});
