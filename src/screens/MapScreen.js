import React, { useState } from 'react';
import {
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { ROUTE_A_STOPS, USER_ROLES } from '../models/gttmsData';
import {
  GttmsOutlinedActionButton,
  GttmsPrimaryButton,
  RouteOverlaySvg,
} from '../components/GttmsComponents';
import { gttmsApi } from '../services/apiClient';

const MAP_BG = require('../../assets/map_bg.png');

export function MapScreen({
  state,
  onToggleSheet,
  onStartRoute,
  onMarkCollected,
}) {
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [issueNote, setIssueNote] = useState('Confirm only after pickup is complete');

  const darkMode = state.darkModeEnabled;
  const cardBg = darkMode ? COLORS.darkCard : COLORS.lightCard;
  const textPrimary = darkMode ? COLORS.darkTextPrimary : COLORS.lightTextPrimary;
  const slateLabel = darkMode ? COLORS.darkTextSecondary : COLORS.slateLabel;

  const isDriver = state.userRole === USER_ROLES.DRIVER;
  const safeIdx = Math.max(0, Math.min(state.currentStopIndex, ROUTE_A_STOPS.length - 1));
  const activeStop = ROUTE_A_STOPS[safeIdx];
  const nextStop = ROUTE_A_STOPS[safeIdx + 1] || null;
  const routePercent = Math.round((safeIdx * 100) / ROUTE_A_STOPS.length);

  const handleSendIssue = async () => {
    const clean = issueText.trim() || 'West Bank Rd. traffic / road delay';
    await gttmsApi.submitIssueReport({ stopCode: activeStop.code, description: clean });
    setIssueNote(`Issue logged via REST API: ${clean}`);
    setIssueText('');
    setShowIssueModal(false);
  };

  return (
    <View style={styles.root}>
      {/* West Bank Road map background + corridor vector */}
      <Image source={MAP_BG} style={styles.mapBg} resizeMode="cover" />
      <View style={styles.routeOverlayWrap} pointerEvents="none">
        <RouteOverlaySvg />
      </View>

      {/* Live GPS Broadcast Banner for Driver Staff Mode */}
      {isDriver && state.isRouteStarted ? (
        <View style={styles.gpsPill}>
          <View style={styles.greenDot} />
          <Text style={styles.gpsPillText}>
            GPS Broadcast Active (5s){state.telemetryQueueNote ? ` • ${state.telemetryQueueNote}` : ''}
          </Text>
        </View>
      ) : null}

      {/* Bottom Floating Sheet */}
      <View style={styles.bottomSheetHost}>
        {!state.isMapSheetExpanded ? (
          <TouchableOpacity
            style={[styles.collapsedPill, { backgroundColor: cardBg }]}
            onPress={onToggleSheet}
            activeOpacity={0.85}
          >
            <View style={styles.grabHandle} />
          </TouchableOpacity>
        ) : isDriver ? (
          <View style={[styles.sheetCard, { backgroundColor: cardBg }]}>
            <TouchableOpacity style={styles.handleHit} onPress={onToggleSheet}>
              <View style={styles.grabHandle} />
            </TouchableOpacity>

            {!state.isRouteStarted ? (
              <View>
                <Text style={styles.blueHeading}>Route A</Text>
                <Text style={[styles.driverAddress, { color: textPrimary }]}>
                  West Bank Road, San Andres, Cainta, Rizal
                </Text>
                <View style={styles.spacer14} />
                <GttmsPrimaryButton text="Start Route" onPress={onStartRoute} trailingPlay />
              </View>
            ) : (
              <View>
                <Text style={[styles.metaLabel, { color: slateLabel }]}>
                  Current Pick-Up Spot -{' '}
                  <Text style={{ color: COLORS.spotOrangeVivid, fontWeight: '800' }}>
                    {activeStop.code}
                  </Text>
                </Text>
                <Text style={[styles.stopHeadline, { color: textPrimary }]}>{activeStop.name}</Text>

                <View style={styles.divider} />
                <Text style={[styles.nextStopText, { color: textPrimary }]}>
                  {nextStop
                    ? `Next: Spot ${nextStop.code} | ${nextStop.name}`
                    : 'Next: Final Turnaround & Dumpsite Unload'}
                </Text>

                <View style={styles.progressHeader}>
                  <Text style={styles.progressLabel}>
                    {safeIdx} of {ROUTE_A_STOPS.length} stops collected
                  </Text>
                  <Text style={styles.progressLabel}>{routePercent}%</Text>
                </View>

                <View style={styles.linearTrack}>
                  <View style={[styles.linearFill, { width: `${routePercent}%` }]} />
                </View>

                <View style={styles.driverBtnRow}>
                  <GttmsPrimaryButton
                    text="Mark As Collected"
                    onPress={onMarkCollected}
                    style={styles.flex12}
                  />
                  <GttmsOutlinedActionButton
                    text="Report Issue"
                    onPress={() => setShowIssueModal(true)}
                    darkMode={darkMode}
                    style={styles.flex10}
                  />
                </View>
                <Text style={[styles.footerNote, { color: slateLabel }]}>{issueNote}</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.sheetCard, styles.centerAlign, { backgroundColor: cardBg }]}>
            <TouchableOpacity style={styles.handleHit} onPress={onToggleSheet}>
              <View style={styles.grabHandle} />
            </TouchableOpacity>

            <Text style={styles.blueHeading}>Truck 17</Text>
            <Text style={[styles.metaLabel, { color: slateLabel }]}>
              Estimated Time of Arrival:
            </Text>
            <Text style={[styles.etaBig, { color: textPrimary }]}>{activeStop.etaText}</Text>

            <View style={styles.distanceRow}>
              <Text style={[styles.distanceText, { color: textPrimary }]}>
                {activeStop.distanceText}
              </Text>
              <View style={styles.vertSep} />
              <Text style={[styles.distanceText, { color: textPrimary }]}>
                Currently at{' '}
                <Text style={{ color: COLORS.spotOrange, fontWeight: '800' }}>
                  Pickup Point {activeStop.code}
                </Text>
              </Text>
            </View>

            <View style={[styles.fillBox, { borderColor: darkMode ? COLORS.borderGrey : '#000000' }]}>
              <View
                style={[
                  styles.fillBar,
                  { width: `${Math.max(0, Math.min(100, state.truckFillPercent))}%` },
                ]}
              />
              <Text
                style={[
                  styles.fillLabel,
                  {
                    color:
                      state.truckFillPercent >= 45 || darkMode
                        ? '#FFFFFF'
                        : COLORS.lightTextPrimary,
                  },
                ]}
              >
                Truck Is {state.truckFillPercent}% Full
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Report Issue Modal */}
      <Modal
        visible={showIssueModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowIssueModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <Text style={styles.modalTitle}>Report Route Issue</Text>
            <Text style={[styles.modalDesc, { color: slateLabel }]}>
              Log traffic delays, blocked alleys, or truck issues on West Bank Road via REST API:
            </Text>
            <TextInput
              style={[styles.modalInput, { color: textPrimary }]}
              value={issueText}
              onChangeText={setIssueText}
              placeholder="e.g., Heavy traffic near Floodway bridge"
              placeholderTextColor={COLORS.lightPlaceholder}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setShowIssueModal(false)} style={styles.modalSecBtn}>
                <Text style={[styles.modalSecText, { color: slateLabel }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSendIssue} style={styles.modalPriBtn}>
                <Text style={styles.modalPriText}>Send Report</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  mapBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  routeOverlayWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 44,
    paddingBottom: 68,
  },
  gpsPill: {
    alignSelf: 'center',
    marginTop: 42,
    backgroundColor: COLORS.brandBlue,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    elevation: 4,
  },
  greenDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.onlineGreen,
  },
  gpsPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  bottomSheetHost: {
    position: 'absolute',
    bottom: 16,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  collapsedPill: {
    width: 96,
    height: 34,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.borderGrey,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  sheetCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.borderGrey,
    paddingHorizontal: 18,
    paddingVertical: 14,
    elevation: 6,
  },
  centerAlign: {
    alignItems: 'center',
  },
  handleHit: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  grabHandle: {
    width: 64,
    height: 8,
    borderRadius: 8,
    backgroundColor: COLORS.handleGrey,
    borderWidth: 1,
    borderColor: COLORS.borderGrey,
  },
  blueHeading: {
    marginTop: 8,
    fontSize: 30,
    fontWeight: '800',
    color: COLORS.brandBlue,
  },
  metaLabel: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: '800',
  },
  etaBig: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: '800',
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 10,
  },
  distanceText: {
    fontSize: 15,
    fontWeight: '700',
  },
  vertSep: {
    width: 1.5,
    height: 18,
    backgroundColor: COLORS.borderGrey,
  },
  fillBox: {
    width: '100%',
    height: 38,
    borderWidth: 1.5,
    marginTop: 14,
    marginBottom: 4,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillBar: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.brandBlue,
  },
  fillLabel: {
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
  },
  driverAddress: {
    marginTop: 6,
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 26,
  },
  spacer14: { height: 14 },
  stopHeadline: {
    marginTop: 4,
    fontSize: 22,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderGrey,
    marginVertical: 10,
  },
  nextStopText: {
    fontSize: 14,
    fontWeight: '700',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.brandBlue,
  },
  linearTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.handleGrey,
    marginTop: 4,
    overflow: 'hidden',
  },
  linearFill: {
    height: '100%',
    backgroundColor: COLORS.brandBlue,
  },
  driverBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  flex12: { flex: 1.2, justifyContent: 'center' },
  flex10: { flex: 1 },
  footerNote: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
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
  },
  modalDesc: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '600',
  },
  modalInput: {
    marginTop: 14,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.borderGrey,
    paddingHorizontal: 14,
    fontSize: 14,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  modalSecBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  modalSecText: { fontSize: 14, fontWeight: '700' },
  modalPriBtn: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalPriText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
