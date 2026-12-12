import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { ALERT_LEAD_OPTIONS, USER_ROLES } from '../models/gttmsData';
import { GttmsToggleSwitch } from '../components/GttmsComponents';

export function SettingsScreen({
  state,
  onEditName,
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
  const [showEditModal, setShowEditModal] = useState(false);
  const [editedName, setEditedName] = useState(state.displayName);
  const [showAlertModal, setShowAlertModal] = useState(false);

  const isGuest = state.userRole === USER_ROLES.GUEST;
  const isDriver = state.userRole === USER_ROLES.DRIVER;
  const darkMode = state.darkModeEnabled;

  const bg = darkMode ? COLORS.darkBg : COLORS.lightBg;
  const cardBg = darkMode ? COLORS.darkCard : COLORS.lightCard;
  const textPrimary = darkMode ? COLORS.darkTextPrimary : COLORS.lightTextPrimary;
  const textSub = darkMode ? COLORS.darkTextSecondary : COLORS.lightTextSecondary;
  const slateLabel = darkMode ? COLORS.darkTextSecondary : COLORS.slateLabel;

  const logoutColor = isGuest ? COLORS.inactiveGrey : COLORS.logoutRed;

  return (
    <ScrollView style={[styles.root, { backgroundColor: bg }]} contentContainerStyle={styles.content}>
      <Text style={[styles.pageTitle, { color: textPrimary }]}>Settings</Text>

      {/* Profile Card */}
      <View style={[styles.profileCard, { backgroundColor: cardBg }]}>
        <View style={styles.avatarBadge}>
          <Text style={styles.avatarText}>{state.avatarTag}</Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={[styles.profileName, { color: textPrimary }]}>{state.displayName}</Text>
          <Text style={[styles.profileSub, { color: textSub }]}>{state.subtitle}</Text>
        </View>
        <TouchableOpacity
          disabled={isGuest}
          onPress={() => {
            setEditedName(state.displayName);
            setShowEditModal(true);
          }}
          style={[
            styles.editBtn,
            { backgroundColor: isGuest ? COLORS.inactiveGrey : COLORS.brandBlue },
          ]}
        >
          <Text style={styles.editBtnText}>Edit</Text>
        </TouchableOpacity>
      </View>

      {isDriver ? (
        <View>
          <Text style={[styles.sectionLabel, { color: slateLabel }]}>LOCATION SHARING</Text>
          <View style={[styles.sectionCard, { backgroundColor: cardBg }]}>
            <ToggleRow
              title="Share Location During Collection"
              checked={state.shareLocationDuringCollection}
              onValueChange={onToggleShareLocation}
              textColor={textPrimary}
            />
            <View style={styles.innerDivider} />
            <ToggleRow
              title="Keep Screen on During Collection"
              checked={state.keepScreenOnDuringCollection}
              onValueChange={onToggleKeepScreenOn}
              textColor={textPrimary}
            />
          </View>

          <Text style={[styles.sectionLabel, { color: slateLabel }]}>NAVIGATION AND ALERTS</Text>
          <View style={[styles.sectionCard, { backgroundColor: cardBg }]}>
            <ToggleRow
              title="TTS Prompt on Next Stop"
              checked={state.ttsPromptOnNextStop}
              onValueChange={onToggleTts}
              textColor={textPrimary}
            />
            <View style={styles.innerDivider} />
            <ToggleRow
              title="Schedule Changes"
              checked={state.scheduleChangesAlert}
              onValueChange={onToggleScheduleChanges}
              textColor={textPrimary}
            />
          </View>
        </View>
      ) : (
        <View>
          <Text style={[styles.sectionLabel, { color: slateLabel }]}>NOTIFICATIONS</Text>
          <View style={styles.notifWrap}>
            <View
              pointerEvents={isGuest ? 'none' : 'auto'}
              style={[
                styles.sectionCard,
                { backgroundColor: cardBg, opacity: isGuest ? 0.35 : 1 },
              ]}
            >
              <ToggleRow
                title="Mobile Push Notifications"
                checked={state.pushNotificationsEnabled}
                onValueChange={onTogglePush}
                disabled={isGuest}
                textColor={textPrimary}
              />
              <View style={styles.innerDivider} />
              <ToggleRow
                title="Opt-In SMS Fallback Alerts"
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
                <Text style={[styles.rowTitle, { color: textPrimary }]}>When to Alert?</Text>
                <View style={styles.alertValueRow}>
                  <Text style={[styles.alertLeadText, { color: textSub }]}>
                    {state.alertLeadOption}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={slateLabel} />
                </View>
              </TouchableOpacity>
            </View>

            {isGuest ? (
              <View style={styles.guestOverlay} pointerEvents="auto">
                <Text style={styles.guestOverlayTitle}>Login to Access</Text>
                <View style={styles.guestActionRow}>
                  <TouchableOpacity
                    style={styles.guestLoginPill}
                    onPress={onLoginFromGuest || onLogoutClick}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.guestLoginText}>Login</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.guestSignUpPill}
                    onPress={onSignUpFromGuest}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.guestSignUpText}>Sign-Up</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.guestOverlaySub}>
                  Don’t Have an Account? Sign-Up as Resident
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      <Text style={[styles.sectionLabel, { color: slateLabel }]}>PREFERENCES & RETENTION</Text>
      <View style={[styles.sectionCard, { backgroundColor: cardBg }]}>
        <ToggleRow
          title="Dark Mode"
          checked={state.darkModeEnabled}
          onValueChange={onToggleDarkMode}
          textColor={textPrimary}
        />
        <View style={styles.innerDivider} />
        <View style={styles.policyRow}>
          <Text style={[styles.policyTitle, { color: textPrimary }]}>Account Policy</Text>
          <Text style={[styles.policyDesc, { color: textSub }]}>
            Inactive accounts are automatically removed after 1 month (30 days). Password resets use Phone / Email via Admin.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.logoutCard, { backgroundColor: cardBg }]}
        onPress={onLogoutClick}
        activeOpacity={0.85}
      >
        <Text style={[styles.logoutText, { color: logoutColor }]}>
          {isGuest ? 'Log Out / Exit Guest' : 'Log Out'}
        </Text>
        <Ionicons name="log-out-outline" size={18} color={logoutColor} />
      </TouchableOpacity>

      {/* Edit Display Name Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <Text style={styles.modalTitle}>Edit Profile Name</Text>
            <TextInput
              style={[styles.modalInput, { color: textPrimary }]}
              value={editedName}
              onChangeText={setEditedName}
              placeholder="Display Name"
              placeholderTextColor={COLORS.lightPlaceholder}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setShowEditModal(false)} style={styles.modalBtnSec}>
                <Text style={[styles.modalBtnSecText, { color: textSub }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  if (editedName.trim()) onEditName(editedName.trim());
                  setShowEditModal(false);
                }}
                style={styles.modalBtnPri}
              >
                <Text style={styles.modalBtnPriText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Alert Lead Selection Modal */}
      <Modal
        visible={showAlertModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAlertModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <Text style={styles.modalTitle}>When to Alert?</Text>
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
                      color: opt === state.alertLeadOption ? COLORS.brandBlue : textPrimary,
                      fontWeight: opt === state.alertLeadOption ? '800' : '600',
                    },
                  ]}
                >
                  {opt}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function ToggleRow({ title, checked, onValueChange, disabled = false, textColor }) {
  return (
    <View style={styles.rowContainer}>
      <Text style={[styles.rowTitle, { color: textColor }]}>{title}</Text>
      <GttmsToggleSwitch checked={checked} onValueChange={onValueChange} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 28, paddingBottom: 32 },
  pageTitle: { fontSize: 32, fontWeight: '800', marginBottom: 18, paddingHorizontal: 6 },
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
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  profileInfo: { flex: 1, marginLeft: 14 },
  profileName: { fontSize: 17, fontWeight: '800' },
  profileSub: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  editBtn: {
    width: 72,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  sectionLabel: {
    marginTop: 22,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  notifWrap: { position: 'relative', borderRadius: 7, overflow: 'hidden' },
  sectionCard: {
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    overflow: 'hidden',
  },
  rowContainer: {
    height: 62,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowTitle: { fontSize: 15, fontWeight: '800', flex: 1, marginRight: 10 },
  innerDivider: { height: 1, backgroundColor: 'rgba(17,19,162,0.35)' },
  alertValueRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alertLeadText: { fontSize: 14, fontWeight: '700' },
  guestOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    elevation: 8,
    backgroundColor: 'rgba(17,19,162,0.84)',
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  guestOverlayTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', letterSpacing: 0.3 },
  guestActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  guestLoginPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  guestLoginText: { color: COLORS.brandBlue, fontSize: 13, fontWeight: '800' },
  guestOverlaySub: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', marginTop: 10 },
  guestSignUpPill: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  guestSignUpText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  policyRow: { paddingHorizontal: 16, paddingVertical: 12 },
  policyTitle: { fontSize: 14, fontWeight: '800' },
  policyDesc: { fontSize: 12, fontWeight: '600', marginTop: 4, lineHeight: 17 },
  logoutCard: {
    marginTop: 22,
    height: 44,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.brandBlue,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoutText: { fontSize: 14, fontWeight: '800' },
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
  modalTitle: { fontSize: 19, fontWeight: '800', color: COLORS.brandBlue, marginBottom: 8 },
  modalInput: {
    marginTop: 6,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.borderGrey,
    paddingHorizontal: 14,
    fontSize: 14,
    fontWeight: '700',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  modalBtnSec: { paddingHorizontal: 12, paddingVertical: 10 },
  modalBtnSecText: { fontSize: 14, fontWeight: '700' },
  modalBtnPri: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalBtnPriText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  leadOptionItem: { paddingVertical: 12 },
  leadOptionText: { fontSize: 15 },
});
