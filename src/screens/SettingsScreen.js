import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { ALERT_LEAD_OPTIONS, USER_ROLES } from '../models/gttmsData';
import { GttmsToggleSwitch } from '../components/GttmsComponents';

export function SettingsScreen({
  state,
  language = 'English',
  onSelectLanguage,
  onEditName,
  onEditLocation,
  onOpenProfileSettings,
  onTogglePush,
  onToggleSms,
  onSelectAlertLead,
  onToggleShareLocation,
  onToggleKeepScreenOn,
  onToggleTts,
  onToggleScheduleChanges,
  onToggleDarkMode,
  onLoginFromGuest,
  onSignUpFromGuest,
  onLogoutClick,
}) {
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);

  const isTagalog = language === 'Tagalog';

  const t = (english, tagalog) =>
    isTagalog ? tagalog : english;

  const isGuest = state.userRole === USER_ROLES.GUEST;
  const isDriver = state.userRole === USER_ROLES.DRIVER;
  const isResident = state.userRole === USER_ROLES.RESIDENT;
  const darkMode = state.darkModeEnabled;

  const bg = darkMode ? COLORS.darkBg : COLORS.lightBg;
  const cardBg = darkMode ? COLORS.darkCard : COLORS.lightCard;
  const textPrimary = darkMode
    ? COLORS.darkTextPrimary
    : COLORS.lightTextPrimary;
  const textSub = darkMode
    ? COLORS.darkTextSecondary
    : COLORS.lightTextSecondary;
  const slateLabel = darkMode
    ? COLORS.darkTextSecondary
    : COLORS.slateLabel;

  const logoutColor = isGuest
    ? COLORS.inactiveGrey
    : COLORS.logoutRed;

  const translatedSubtitle = (() => {
    if (!isTagalog) return state.subtitle;

    if (isResident) return 'Rehistradong Residente';
    if (isDriver) return 'Driver ng Koleksyon';
    if (isGuest) return 'Bisita';

    return state.subtitle;
  })();

  const translateAlertOption = (option) => {
    if (!isTagalog) return option;

    return option
      .replace(/Pick-up Point Early/gi, 'Bago ang pick-up point')
      .replace(/Pick-up Point/gi, 'Punto ng Koleksyon')
      .replace(/Early/gi, 'Maaga')
      .replace(/Before/gi, 'Bago');
  };

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.pageTitle, { color: textPrimary }]}>
        {t('Settings', 'Mga Setting')}
      </Text>

      {/* Profile Card */}
      <View style={[styles.profileCard, { backgroundColor: cardBg }]}>
        <View style={styles.avatarBadge}>
          <Text style={styles.avatarText}>{state.avatarTag}</Text>
        </View>

        <View style={styles.profileInfo}>
          <Text style={[styles.profileName, { color: textPrimary }]}>
            {state.displayName}
          </Text>

          <Text style={[styles.profileSub, { color: textSub }]}>
            {translatedSubtitle}
          </Text>
        </View>

        <TouchableOpacity
          disabled={isGuest}
          onPress={onOpenProfileSettings}
          style={[
            styles.editBtn,
            {
              backgroundColor: isGuest
                ? COLORS.inactiveGrey
                : COLORS.brandBlue,
            },
          ]}
          activeOpacity={0.8}
        >
          <Text style={styles.editBtnText}>
            {t('Edit', 'I-edit')}
          </Text>
        </TouchableOpacity>
      </View>

      {isDriver ? (
        <View>
          <Text style={[styles.sectionLabel, { color: slateLabel }]}>
            {t('LOCATION SHARING', 'PAGBABAHAGI NG LOKASYON')}
          </Text>

          <View style={[styles.sectionCard, { backgroundColor: cardBg }]}>
            <ToggleRow
              title={t(
                'Share Location During Collection',
                'Ibahagi ang Lokasyon Habang Nangongolekta'
              )}
              checked={state.shareLocationDuringCollection}
              onValueChange={onToggleShareLocation}
              textColor={textPrimary}
            />

            <View style={styles.innerDivider} />

            <ToggleRow
              title={t(
                'Keep Screen on During Collection',
                'Panatilihing Naka-on ang Screen Habang Nangongolekta'
              )}
              checked={state.keepScreenOnDuringCollection}
              onValueChange={onToggleKeepScreenOn}
              textColor={textPrimary}
            />
          </View>

          <Text style={[styles.sectionLabel, { color: slateLabel }]}>
            {t('NAVIGATION AND ALERTS', 'NAVIGASYON AT MGA ALERT')}
          </Text>

          <View style={[styles.sectionCard, { backgroundColor: cardBg }]}>
            <ToggleRow
              title={t(
                'TTS Prompt on Next Stop',
                'Voice Prompt sa Susunod na Hinto'
              )}
              checked={state.ttsPromptOnNextStop}
              onValueChange={onToggleTts}
              textColor={textPrimary}
            />

            <View style={styles.innerDivider} />

            <ToggleRow
              title={t(
                'Schedule Changes',
                'Mga Pagbabago sa Iskedyul'
              )}
              checked={state.scheduleChangesAlert}
              onValueChange={onToggleScheduleChanges}
              textColor={textPrimary}
            />
          </View>
        </View>
      ) : (
        <View>
          <Text style={[styles.sectionLabel, { color: slateLabel }]}>
            {t('NOTIFICATIONS', 'MGA ABISO')}
          </Text>

          <View style={styles.notifWrap}>
            <View
              pointerEvents={isGuest ? 'none' : 'auto'}
              style={[
                styles.sectionCard,
                { backgroundColor: cardBg },
              ]}
            >
              <ToggleRow
                title={t(
                  'Mobile Push Notifications',
                  'Mga Push Notification sa Mobile'
                )}
                checked={state.pushNotificationsEnabled}
                onValueChange={onTogglePush}
                disabled={isGuest}
                textColor={textPrimary}
              />

              <View style={styles.innerDivider} />

              <ToggleRow
                title={t(
                  'Opt-In SMS Fallback Alerts',
                  'Mga Alternatibong Alerto sa SMS'
                )}
                checked={state.smsNotificationsEnabled}
                onValueChange={onToggleSms}
                disabled={isGuest}
                textColor={textPrimary}
              />

              <View style={styles.innerDivider} />

              <TouchableOpacity
                disabled={isGuest}
                onPress={() => setShowAlertModal(true)}
                style={styles.rowContainer}
              >
                <Text style={[styles.rowTitle, { color: textPrimary }]}>
                  {t('When to Alert?', 'Kailan Mag-aabiso?')}
                </Text>

                <View style={styles.alertValueRow}>
                  <Text style={[styles.alertLeadText, { color: textSub }]}>
                    {translateAlertOption(state.alertLeadOption)}
                  </Text>

                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={slateLabel}
                  />
                </View>
              </TouchableOpacity>
            </View>

            {isGuest ? (
              <View style={styles.guestOverlay} pointerEvents="auto">
                <TouchableOpacity
                  onPress={onLoginFromGuest || onLogoutClick}
                  activeOpacity={0.85}
                >
                  <Text style={styles.guestOverlayTitle}>
                    {t('Login to Access', 'Mag-login upang Ma-access')}
                  </Text>
                </TouchableOpacity>

                <View style={styles.guestOverlayRow}>
                  <Text style={styles.guestOverlaySub}>
                    {t(
                      'Don’t Have an Account?',
                      'Wala Pang Account?'
                    )}
                  </Text>

                  <TouchableOpacity
                    style={styles.guestSignUpPill}
                    onPress={onSignUpFromGuest}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.guestSignUpText}>
                      {t('Sign-Up', 'Mag-sign Up')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      )}

      <Text style={[styles.sectionLabel, { color: slateLabel }]}>
        {t(
          'PREFERENCES & RETENTION',
          'MGA KAGUSTUHAN AT PAGPAPANATILI NG ACCOUNT'
        )}
      </Text>

      <View style={[styles.sectionCard, { backgroundColor: cardBg }]}>
        <ToggleRow
          title={t('Dark Mode', 'Dark Mode')}
          checked={state.darkModeEnabled}
          onValueChange={onToggleDarkMode}
          textColor={textPrimary}
        />

        <View style={styles.innerDivider} />

        <TouchableOpacity
          onPress={() => setShowLanguageModal(true)}
          style={styles.rowContainer}
          activeOpacity={0.7}
        >
          <Text style={[styles.rowTitle, { color: textPrimary }]}>
            {t('Language', 'Wika')}
          </Text>

          <View style={styles.alertValueRow}>
            <Text style={[styles.alertLeadText, { color: textSub }]}>
              {language}
            </Text>

            <Ionicons
              name="chevron-down"
              size={16}
              color={slateLabel}
            />
          </View>
        </TouchableOpacity>

        <View style={styles.innerDivider} />

        <View style={styles.policyRow}>
          <Text style={[styles.policyTitle, { color: textPrimary }]}>
            {t('Account Policy', 'Patakaran sa Account')}
          </Text>

          <Text style={[styles.policyDesc, { color: textSub }]}>
            {t(
              'Inactive accounts are automatically removed after 1 month (30 days). Residents reset passwords via OTP (+63 phone); Staff resets use Admin.',
              'Awtomatikong inaalis ang mga hindi aktibong account pagkalipas ng 1 buwan (30 araw). Maaaring mag-reset ng password ang mga residente gamit ang OTP (+63 na numero ng telepono); ang mga staff ay magpapasagawa nito sa Admin.'
            )}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.logoutCard, { backgroundColor: cardBg }]}
        onPress={onLogoutClick}
        activeOpacity={0.85}
      >
        <Text style={[styles.logoutText, { color: logoutColor }]}>
          {isGuest
            ? t('Log Out / Exit Guest', 'Mag-logout / Lumabas sa Bisita')
            : t('Log Out', 'Mag-logout')}
        </Text>

        <Ionicons
          name="log-out-outline"
          size={18}
          color={logoutColor}
        />
      </TouchableOpacity>

      {/* Alert Lead Selection Modal */}
      <Modal
        visible={showAlertModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAlertModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <Text style={styles.modalTitle}>
              {t('When to Alert?', 'Kailan Mag-aabiso?')}
            </Text>

            {ALERT_LEAD_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt}
                onPress={() => {
                  onSelectAlertLead(opt);
                  setShowAlertModal(false);
                }}
                style={styles.leadOptionItem}
              >
                <Text
                  style={[
                    styles.leadOptionText,
                    {
                      color:
                        opt === state.alertLeadOption
                          ? COLORS.brandBlue
                          : textPrimary,
                      fontWeight:
                        opt === state.alertLeadOption ? '800' : '600',
                    },
                  ]}
                >
                  {translateAlertOption(opt)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Language Selection Modal */}
      <Modal
        visible={showLanguageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLanguageModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <Text style={styles.modalTitle}>
              {t('Select Language', 'Pumili ng Wika')}
            </Text>

            {['English', 'Tagalog'].map((option) => (
              <TouchableOpacity
                key={option}
                onPress={() => {
                  onSelectLanguage?.(option);
                  setShowLanguageModal(false);
                }}
                style={styles.languageOptionItem}
              >
                <Text
                  style={[
                    styles.languageOptionText,
                    {
                      color:
                        language === option
                          ? COLORS.brandBlue
                          : textPrimary,
                      fontWeight:
                        language === option ? '800' : '600',
                    },
                  ]}
                >
                  {option}
                </Text>

                {language === option ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={COLORS.brandBlue}
                  />
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ToggleRow({
  title,
  checked,
  onValueChange,
  disabled = false,
  textColor,
}) {
  return (
    <View style={styles.rowContainer}>
      <Text style={[styles.rowTitle, { color: textColor }]}>
        {title}
      </Text>

      <GttmsToggleSwitch
        checked={checked}
        onValueChange={onValueChange}
        disabled={disabled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 32,
  },
  pageTitle: {
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 18,
    paddingHorizontal: 6,
  },
  profileCard: {
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    paddingHorizontal: 16,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBadge: {
    width: 50,
    height: 50,
    borderRadius: 7,
    backgroundColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '800',
  },
  profileSub: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  editBtn: {
    width: 72,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  sectionLabel: {
    marginTop: 22,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  notifWrap: {
    position: 'relative',
    borderRadius: 7,
    overflow: 'hidden',
  },
  sectionCard: {
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    overflow: 'hidden',
  },
  rowContainer: {
    minHeight: 62,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
    marginRight: 10,
  },
  innerDivider: {
    height: 1,
    backgroundColor: 'rgba(17,19,162,0.35)',
  },
  alertValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  alertLeadText: {
    fontSize: 14,
    fontWeight: '700',
  },
  guestOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 20,
    elevation: 8,
    backgroundColor: 'rgba(17,19,162,0.58)',
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  guestOverlayTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  guestOverlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  guestOverlaySub: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  guestSignUpPill: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  guestSignUpText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  policyRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  policyTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  policyDesc: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 17,
  },
  logoutCard: {
    marginTop: 22,
    minHeight: 44,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.brandBlue,
    marginBottom: 8,
  },
  leadOptionItem: {
    paddingVertical: 12,
  },
  leadOptionText: {
    fontSize: 15,
  },
  languageOptionItem: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  languageOptionText: {
    fontSize: 15,
  },
});