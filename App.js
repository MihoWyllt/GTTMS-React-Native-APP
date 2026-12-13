import React, { useState, useEffect } from 'react';
import { testSupabaseConnection } from './src/lib/testConnection';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ALERT_LEAD_OPTIONS,
  AUTH_ROUTES,
  MAIN_TABS,
  USER_ROLES,
  advanceDriverStop,
  authenticateUser,
  avatarFromName,
  buildGuestSession,
  resetResidentPasswordByPhone,
  validateResidentRegistration,
} from './src/models/gttmsData';
import { gttmsApi } from './src/services/apiClient';
import { LoginScreen, SignUpScreen } from './src/screens/AuthScreens';
import { MapScreen } from './src/screens/MapScreen';
import { ScheduleScreen } from './src/screens/ScheduleScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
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
};

export default function App() {
  const [registeredAccounts, setRegisteredAccounts] = useState([]);
  const [uiState, setUiState] = useState(INITIAL_STATE);

    useEffect(() => {
    testSupabaseConnection();
  }, []);

  const handleLoginSubmit = (username, password, role) => {
    const auth = authenticateUser({
      username,
      password,
      selectedRole: role,
      registeredAccounts,
    });
    if (auth.ok) {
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
      }));
    }
    return auth;
  };

  const handleResetResidentPassword = ({ phone, otp, newPassword }) => {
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

  const handleContinueAsGuest = () => {
    const guest = buildGuestSession();
    setUiState((prev) => ({
      ...prev,
      authRoute: AUTH_ROUTES.MAIN,
      userRole: guest.role,
      activeTab: MAIN_TABS.MAP,
      displayName: guest.displayName,
      subtitle: guest.subtitle,
      avatarTag: guest.avatarTag,
      isMapSheetExpanded: true,
    }));
  };

  const handleSignUpComplete = (form) => {
    const reg = validateResidentRegistration({
      ...form,
      existingAccounts: registeredAccounts,
    });
    if (reg.ok) {
      setRegisteredAccounts((prev) => [...prev, reg.account]);
      gttmsApi.syncRegistration(reg.account);
      setUiState((prev) => ({
        ...prev,
        authRoute: AUTH_ROUTES.MAIN,
        userRole: USER_ROLES.RESIDENT,
        activeTab: MAIN_TABS.MAP,
        displayName: reg.account.username,
        subtitle: 'Registered Resident',
        avatarTag: avatarFromName(reg.account.username),
        isMapSheetExpanded: true,
      }));
    }
    return reg;
  };

  const handleStartRoute = async () => {
    setUiState((prev) => ({ ...prev, isRouteStarted: true }));
    const res = await gttmsApi.streamDriverTelemetry({
      stopIndex: uiState.currentStopIndex,
      fillPercent: uiState.truckFillPercent,
      event: 'ROUTE_STARTED',
    });
    setUiState((prev) => ({
      ...prev,
      telemetryQueueNote: res.synced ? 'API Synced' : `Offline Buffered (${res.queuedCount})`,
    }));
  };

  const handleMarkCollected = async () => {
    const { nextIndex, completedCycle } = advanceDriverStop(uiState.currentStopIndex);
    const nextFill = Math.min(95, Math.max(20, (nextIndex + 1) * 18));
    setUiState((prev) => ({
      ...prev,
      currentStopIndex: nextIndex,
      isRouteStarted: !completedCycle,
      truckFillPercent: nextFill,
    }));
    await gttmsApi.streamDriverTelemetry({
      stopIndex: nextIndex,
      fillPercent: nextFill,
      event: completedCycle ? 'CYCLE_COMPLETED' : 'STOP_COLLECTED',
    });
  };

  const statusBarBg =
    uiState.authRoute === AUTH_ROUTES.MAIN
      ? uiState.darkModeEnabled
        ? COLORS.darkBg
        : COLORS.lightBg
      : COLORS.brandBlue;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.safe, { backgroundColor: statusBarBg }]}>
        <StatusBar
          style={
            uiState.authRoute !== AUTH_ROUTES.MAIN || uiState.darkModeEnabled ? 'light' : 'dark'
          }
        />

        {uiState.authRoute === AUTH_ROUTES.LOGIN ? (
          <LoginScreen
            selectedRole={uiState.loginRoleSelection}
            onSelectRole={(role) => setUiState((p) => ({ ...p, loginRoleSelection: role }))}
            onLoginSubmit={handleLoginSubmit}
            onResetResidentPassword={handleResetResidentPassword}
            onContinueAsGuest={handleContinueAsGuest}
            onGoToSignUp={() => setUiState((p) => ({ ...p, authRoute: AUTH_ROUTES.SIGN_UP }))}
          />
        ) : uiState.authRoute === AUTH_ROUTES.SIGN_UP ? (
          <SignUpScreen
            onSignUpComplete={handleSignUpComplete}
            onBackToLogin={() => setUiState((p) => ({ ...p, authRoute: AUTH_ROUTES.LOGIN }))}
          />
        ) : (
          <View style={styles.mainShell}>
            <View style={styles.tabBody}>
              {uiState.activeTab === MAIN_TABS.MAP ? (
                <MapScreen
                  state={uiState}
                  onToggleSheet={() =>
                    setUiState((p) => ({ ...p, isMapSheetExpanded: !p.isMapSheetExpanded }))
                  }
                  onStartRoute={handleStartRoute}
                  onMarkCollected={handleMarkCollected}
                />
              ) : uiState.activeTab === MAIN_TABS.SCHEDULE ? (
                <ScheduleScreen
                  role={uiState.userRole}
                  selectedDayIndex={uiState.selectedDayIndex}
                  onSelectDay={(idx) => setUiState((p) => ({ ...p, selectedDayIndex: idx }))}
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
                  onEditName={(name) =>
                    setUiState((p) => ({
                      ...p,
                      displayName: name,
                      avatarTag: avatarFromName(name),
                    }))
                  }
                  onTogglePush={(v) => setUiState((p) => ({ ...p, pushNotificationsEnabled: v }))}
                  onToggleSms={(v) => setUiState((p) => ({ ...p, smsNotificationsEnabled: v }))}
                  onSelectAlertLead={(opt) => setUiState((p) => ({ ...p, alertLeadOption: opt }))}
                  onToggleShareLocation={(v) =>
                    setUiState((p) => ({ ...p, shareLocationDuringCollection: v }))
                  }
                  onToggleKeepScreenOn={(v) =>
                    setUiState((p) => ({ ...p, keepScreenOnDuringCollection: v }))
                  }
                  onToggleTts={(v) => setUiState((p) => ({ ...p, ttsPromptOnNextStop: v }))}
                  onToggleScheduleChanges={(v) =>
                    setUiState((p) => ({ ...p, scheduleChangesAlert: v }))
                  }
                  onToggleDarkMode={(v) => setUiState((p) => ({ ...p, darkModeEnabled: v }))}
                  onLoginFromGuest={() =>
                    setUiState({ ...INITIAL_STATE, darkModeEnabled: uiState.darkModeEnabled })
                  }
                  onSignUpFromGuest={() =>
                    setUiState((p) => ({ ...p, authRoute: AUTH_ROUTES.SIGN_UP }))
                  }
                  onLogoutClick={() =>
                    setUiState({ ...INITIAL_STATE, darkModeEnabled: uiState.darkModeEnabled })
                  }
                />
              )}
            </View>

            <GttmsBottomNavBar
              activeTab={uiState.activeTab}
              onTabSelected={(tab) => setUiState((p) => ({ ...p, activeTab: tab }))}
              darkMode={uiState.darkModeEnabled}
            />
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  mainShell: { flex: 1 },
  tabBody: { flex: 1 },
});

