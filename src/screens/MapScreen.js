import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { WebView } from 'react-native-webview';

import { COLORS } from '../theme/colors';
import { ROUTE_A_STOPS, USER_ROLES } from '../models/gttmsData';

import {
  GttmsOutlinedActionButton,
  GttmsPrimaryButton,
} from '../components/GttmsComponents';

import { gttmsApi } from '../services/apiClient';

const MAP_STOPS = [
  {
    code: 'A',
    name: 'Floodway Bridge Entry, West Bank Rd.',
    latitude: 14.566449502794274,
    longitude: 121.10936579724822,
  },
  {
    code: 'B',
    name: 'San Andres Gate 2, West Bank Rd.',
    latitude: 14.561816117269089,
    longitude: 121.10845195352226,
  },
  {
    code: 'C',
    name: 'Cup Street (Frost N Cup), West Bank Rd.',
    latitude: 14.567113376827674,
    longitude: 121.10509056675049,
  },
  {
    code: 'D',
    name: 'Creamer St., West Bank Rd.',
    latitude: 14.554711348340977,
    longitude: 121.1142654448012,
  },
  {
    code: 'E',
    name: 'Sitio Victoria Turnaround, Cainta',
    latitude: 14.572531898005396,
    longitude: 121.12204310722804,
  },
];

const MAP_HTML = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">

<link
  rel="stylesheet"
  href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
/>

<style>
html, body {
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
  background: #E5E7EB;
}

#map {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: #E5E7EB;
}

.leaflet-container {
  font-family: Arial, sans-serif;
}

.leaflet-popup-content-wrapper {
  border-radius: 10px;
}

.leaflet-popup-content {
  font-size: 13px;
  line-height: 1.5;
}
</style>
</head>

<body>
<div id="map"></div>

<script>
const stops = ${JSON.stringify(MAP_STOPS)};

function sendMessage(message) {
  try {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(String(message));
    }
  } catch (error) {
    console.log(error);
  }
}

window.onerror = function(message, source, line, column, error) {
  sendMessage(
    'MAP JAVASCRIPT ERROR: ' +
    message +
    ' | Source: ' + source +
    ' | Line: ' + line +
    ' | Column: ' + column +
    ' | Details: ' + (error ? error.stack : 'Unavailable')
  );
};

window.addEventListener('unhandledrejection', function(event) {
  sendMessage('MAP PROMISE ERROR: ' + String(event.reason));
});

function initializeMap() {
  try {
    sendMessage('MAP INITIALIZATION STARTED');

    if (typeof L === 'undefined') {
      sendMessage('ERROR: LEAFLET LIBRARY NOT FOUND');
      return;
    }

    const mapElement = document.getElementById('map');

    if (!mapElement) {
      sendMessage('ERROR: MAP CONTAINER NOT FOUND');
      return;
    }

    const validStops = stops.filter(stop =>
      Number.isFinite(stop.latitude) &&
      Number.isFinite(stop.longitude) &&
      Math.abs(stop.latitude) <= 90 &&
      Math.abs(stop.longitude) <= 180
    );

    if (validStops.length === 0) {
      sendMessage('ERROR: NO VALID PICKUP COORDINATES');
      return;
    }

    const map = L.map(mapElement, {
      zoomControl: true,
      attributionControl: true
    });

    const tileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      }
    );

    tileLayer.on('tileerror', function(event) {
      sendMessage(
        'OPENSTREETMAP TILE ERROR: ' +
        (event.tile ? event.tile.src : 'Unknown tile')
      );
    });

    tileLayer.on('load', function() {
      sendMessage('OPENSTREETMAP TILES LOADED');
    });

    tileLayer.addTo(map);

    const coordinates = validStops.map(stop => [
      stop.latitude,
      stop.longitude
    ]);

    L.polyline(coordinates, {
      color: '#1769AA',
      weight: 5,
      opacity: 0.95
    }).addTo(map);

    validStops.forEach(stop => {
      L.circleMarker(
        [stop.latitude, stop.longitude],
        {
          radius: 9,
          color: '#FFFFFF',
          weight: 3,
          fillColor: '#F28C28',
          fillOpacity: 1
        }
      )
      .addTo(map)
      .bindPopup(
        '<b>Pickup Point ' + stop.code + '</b><br>' +
        stop.name
      );
    });

    map.fitBounds(coordinates, {
      padding: [35, 35]
    });

    setTimeout(function() {
      map.invalidateSize();
      sendMessage('GTTMS MAP INITIALIZED');
    }, 1000);

  } catch (error) {
    sendMessage(
      'MAP INITIALIZATION FAILED: ' +
      error.message +
      ' | ' +
      (error.stack || 'No stack available')
    );
  }
}
</script>

<script
  crossorigin="anonymous"
  src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
  onload="sendMessage('LEAFLET LOADED'); initializeMap();"
  onerror="sendMessage('LEAFLET SCRIPT DOWNLOAD FAILED')"
></script>

</body>
</html>
`;

export function MapScreen({
  state,
  onToggleSheet,
  onStartRoute,
  onMarkCollected,
}) {
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [issueNote, setIssueNote] = useState(
    'Confirm only after pickup is complete'
  );

  const darkMode = state.darkModeEnabled;

  const cardBg = darkMode
    ? COLORS.darkCard
    : COLORS.lightCard;

  const textPrimary = darkMode
    ? COLORS.darkTextPrimary
    : COLORS.lightTextPrimary;

  const slateLabel = darkMode
    ? COLORS.darkTextSecondary
    : COLORS.slateLabel;

  const isDriver = state.userRole === USER_ROLES.DRIVER;

  const safeIdx = Math.max(
    0,
    Math.min(
      state.currentStopIndex || 0,
      ROUTE_A_STOPS.length - 1
    )
  );

  const activeStop = ROUTE_A_STOPS[safeIdx];
  const nextStop = ROUTE_A_STOPS[safeIdx + 1] || null;

  const routePercent = Math.round(
    (safeIdx * 100) / ROUTE_A_STOPS.length
  );

  const handleSendIssue = async () => {
    const clean =
      issueText.trim() || 'West Bank Rd. traffic / road delay';

    try {
      await gttmsApi.submitIssueReport({
        stopCode: activeStop.code,
        description: clean,
      });

      setIssueNote(`Issue logged via REST API: ${clean}`);
      setIssueText('');
      setShowIssueModal(false);
    } catch (error) {
      console.log('ISSUE REPORT ERROR:', error);
      setIssueNote('Unable to send issue report. Please try again.');
    }
  };

  return (
    <View style={styles.root}>
      <WebView
        source={{ html: MAP_HTML }}
        style={styles.map}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        mixedContentMode="compatibility"
        onLoadEnd={() => {
          console.log('GTTMS WEBVIEW FINISHED LOADING');
        }}
        onMessage={(event) => {
          console.log(
            'GTTMS MAP MESSAGE:',
            event.nativeEvent.data
          );
        }}
        onError={(event) => {
          console.log(
            'MAP WEBVIEW ERROR:',
            event.nativeEvent
          );
        }}
        onHttpError={(event) => {
          console.log(
            'MAP HTTP ERROR:',
            event.nativeEvent
          );
        }}
      />

      {isDriver && state.isRouteStarted ? (
        <View style={styles.gpsPill}>
          <View style={styles.greenDot} />
          <Text style={styles.gpsPillText}>
            GPS Broadcast Active (5s)
            {state.telemetryQueueNote
              ? ` • ${state.telemetryQueueNote}`
              : ''}
          </Text>
        </View>
      ) : null}

      <View style={styles.bottomSheetHost}>
        {!state.isMapSheetExpanded ? (
          <TouchableOpacity
            style={[
              styles.collapsedPill,
              { backgroundColor: cardBg },
            ]}
            onPress={onToggleSheet}
            activeOpacity={0.85}
          >
            <View style={styles.grabHandle} />
          </TouchableOpacity>
        ) : isDriver ? (
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: cardBg },
            ]}
          >
            <TouchableOpacity
              style={styles.handleHit}
              onPress={onToggleSheet}
            >
              <View style={styles.grabHandle} />
            </TouchableOpacity>

            {!state.isRouteStarted ? (
              <View>
                <Text style={styles.blueHeading}>
                  Route A
                </Text>

                <Text
                  style={[
                    styles.driverAddress,
                    { color: textPrimary },
                  ]}
                >
                  West Bank Road, San Andres, Cainta, Rizal
                </Text>

                <View style={styles.spacer14} />

                <GttmsPrimaryButton
                  text="Start Route"
                  onPress={onStartRoute}
                  trailingPlay
                />
              </View>
            ) : (
              <View>
                <Text
                  style={[
                    styles.metaLabel,
                    { color: slateLabel },
                  ]}
                >
                  Current Pick-Up Spot -{' '}
                  <Text
                    style={{
                      color: COLORS.spotOrangeVivid,
                      fontWeight: '800',
                    }}
                  >
                    {activeStop.code}
                  </Text>
                </Text>

                <Text
                  style={[
                    styles.stopHeadline,
                    { color: textPrimary },
                  ]}
                >
                  {activeStop.name}
                </Text>

                <View style={styles.divider} />

                <Text
                  style={[
                    styles.nextStopText,
                    { color: textPrimary },
                  ]}
                >
                  {nextStop
                    ? `Next: Spot ${nextStop.code} | ${nextStop.name}`
                    : 'Next: Final Turnaround & Dumpsite Unload'}
                </Text>

                <View style={styles.progressHeader}>
                  <Text style={styles.progressLabel}>
                    {safeIdx} of {ROUTE_A_STOPS.length} stops collected
                  </Text>

                  <Text style={styles.progressLabel}>
                    {routePercent}%
                  </Text>
                </View>

                <View style={styles.linearTrack}>
                  <View
                    style={[
                      styles.linearFill,
                      { width: `${routePercent}%` },
                    ]}
                  />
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

                <Text
                  style={[
                    styles.footerNote,
                    { color: slateLabel },
                  ]}
                >
                  {issueNote}
                </Text>
              </View>
            )}
          </View>
        ) : (
          <View
            style={[
              styles.sheetCard,
              styles.centerAlign,
              { backgroundColor: cardBg },
            ]}
          >
            <TouchableOpacity
              style={styles.handleHit}
              onPress={onToggleSheet}
            >
              <View style={styles.grabHandle} />
            </TouchableOpacity>

            <Text style={styles.blueHeading}>
              Truck 17
            </Text>

            <Text
              style={[
                styles.metaLabel,
                { color: slateLabel },
              ]}
            >
              Estimated Time of Arrival:
            </Text>

            <Text
              style={[
                styles.etaBig,
                { color: textPrimary },
              ]}
            >
              {activeStop.etaText}
            </Text>

            <View style={styles.distanceRow}>
              <Text
                style={[
                  styles.distanceText,
                  { color: textPrimary },
                ]}
              >
                {activeStop.distanceText}
              </Text>

              <View style={styles.vertSep} />

              <Text
                style={[
                  styles.distanceText,
                  { color: textPrimary },
                ]}
              >
                Currently at{' '}
                <Text
                  style={{
                    color: COLORS.spotOrange,
                    fontWeight: '800',
                  }}
                >
                  Pickup Point {activeStop.code}
                </Text>
              </Text>
            </View>

            <View
              style={[
                styles.fillBox,
                {
                  borderColor: darkMode
                    ? COLORS.borderGrey
                    : '#000000',
                },
              ]}
            >
              <View
                style={[
                  styles.fillBar,
                  {
                    width: `${Math.max(
                      0,
                      Math.min(
                        100,
                        state.truckFillPercent || 0
                      )
                    )}%`,
                  },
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

      <Modal
        visible={showIssueModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowIssueModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: cardBg },
            ]}
          >
            <Text style={styles.modalTitle}>
              Report Route Issue
            </Text>

            <Text
              style={[
                styles.modalDesc,
                { color: slateLabel },
              ]}
            >
              Log traffic delays, blocked alleys, or truck issues on
              West Bank Road via REST API:
            </Text>

            <TextInput
              style={[
                styles.modalInput,
                { color: textPrimary },
              ]}
              value={issueText}
              onChangeText={setIssueText}
              placeholder="e.g., Heavy traffic near Floodway bridge"
              placeholderTextColor={COLORS.lightPlaceholder}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setShowIssueModal(false)}
                style={styles.modalSecBtn}
              >
                <Text
                  style={[
                    styles.modalSecText,
                    { color: slateLabel },
                  ]}
                >
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSendIssue}
                style={styles.modalPriBtn}
              >
                <Text style={styles.modalPriText}>
                  Send Report
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#E5E7EB',
  },

  map: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#E5E7EB',
  },

  gpsPill: {
    position: 'absolute',
    top: 42,
    alignSelf: 'center',
    backgroundColor: COLORS.brandBlue,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    elevation: 4,
    zIndex: 5,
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
    zIndex: 10,
    elevation: 10,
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

  spacer14: {
    height: 14,
  },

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

  flex12: {
    flex: 1.2,
    justifyContent: 'center',
  },

  flex10: {
    flex: 1,
  },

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

  modalSecBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  modalSecText: {
    fontSize: 14,
    fontWeight: '700',
  },

  modalPriBtn: {
    backgroundColor: COLORS.brandBlue,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },

  modalPriText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
