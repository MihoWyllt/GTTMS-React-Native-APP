import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator,
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { gttmsApi } from '../services/apiClient';

const GREEN = '#27834B';
const DARK = '#172B22';
const MUTED = '#748078';

function buildPickerHtml(latitude, longitude, isTagalog = false) {
  const mapHint = isTagalog
    ? 'Ilipat ang mapa upang maitapat ang pin sa inyong tahanan.'
    : 'Move the map to place the pin on your home.';

  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html,body,#map{
  height:100%;width:100%;margin:0;padding:0;
}
#pin{
  position:absolute;z-index:1000;left:50%;top:50%;
  transform:translate(-50%,-100%);font-size:38px;
  pointer-events:none;text-shadow:0 2px 4px #555;
}
#hint{
  position:absolute;z-index:1000;bottom:14px;left:12px;right:12px;
  background:white;padding:11px 14px;border-radius:12px;
  text-align:center;font-family:Arial;font-size:13px;
  box-shadow:0 2px 8px #0003;pointer-events:none;
}
.leaflet-control-attribution{font-size:9px;}
</style>
</head>
<body>
<div id="map"></div>
<div id="hint">${mapHint}</div>
<div id="pin">📍</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map('map', {
  minZoom:5,maxZoom:19,zoomSnap:1,zoomDelta:1,
  scrollWheelZoom:true,touchZoom:true,doubleClickZoom:true,
  zoomControl:true,dragging:true
}).setView([${latitude}, ${longitude}], 17);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  minZoom:5,maxZoom:19,
  attribution:'&copy; OpenStreetMap contributors'
}).addTo(map);

function sendCenter() {
  const center = map.getCenter();
  window.ReactNativeWebView.postMessage(JSON.stringify({
    type:'center',
    latitude:center.lat,
    longitude:center.lng
  }));
}

map.on('moveend', sendCenter);

setTimeout(function() {
  map.invalidateSize();
  sendCenter();
}, 500);
</script>
</body>
</html>`;
}

function parseSavedCoordinates(value) {
  if (!value) return null;

  if (typeof value === 'object') {
    if (value.coordinates && Array.isArray(value.coordinates)) {
      return {
        longitude: Number(value.coordinates[0]),
        latitude: Number(value.coordinates[1]),
      };
    }

    if (
      Number.isFinite(Number(value.latitude)) &&
      Number.isFinite(Number(value.longitude))
    ) {
      return {
        latitude: Number(value.latitude),
        longitude: Number(value.longitude),
      };
    }
  }

  if (typeof value === 'string') {
    const match = value.match(
      /POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i
    );

    if (match) {
      return {
        longitude: Number(match[1]),
        latitude: Number(match[2]),
      };
    }

    try {
      return parseSavedCoordinates(JSON.parse(value));
    } catch (_) {
      return null;
    }
  }

  return null;
}

async function getReadableAddress(latitude, longitude) {
  try {
    const results = await Location.reverseGeocodeAsync({
      latitude,
      longitude,
    });

    const place = results?.[0];

    if (!place) {
      return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
    }

    const parts = [
      place.name,
      place.street,
      place.district,
      place.city,
      place.region,
    ].filter(Boolean);

    return [...new Set(parts)].join(', ') ||
      `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  } catch (error) {
    console.log('REVERSE GEOCODING ERROR:', error);
    return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  }
}

export function MyLocationScreen({
  onBack,
  darkMode = false,
  isDemoMode = false,
  language = 'English',
}) {
  const isTagalog = language === 'Tagalog';

  const t = (english, tagalog) =>
    isTagalog ? tagalog : english;

  const [savedAddress, setSavedAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerLocating, setPickerLocating] = useState(false);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [pickerStartPoint, setPickerStartPoint] = useState(null);

  const [selectedAddress, setSelectedAddress] = useState('');
  const [pickerLoading, setPickerLoading] = useState(false);

  const webViewRef = useRef(null);
  const addressRequestRef = useRef(0);

  const background = darkMode ? '#172332' : '#F5F8F5';
  const card = darkMode ? '#202F40' : '#FFFFFF';
  const textColor = darkMode ? '#FFFFFF' : DARK;
  const mutedColor = darkMode ? '#B6C3CE' : MUTED;

  // LOAD SAVED HOME LOCATION

  const loadSavedLocation = async () => {
    setLoading(true);

    try {
      if (isDemoMode) {
        const saved = await AsyncStorage.getItem(
          '@gttms_demo_resident_location_v1'
        );

        if (saved) {
          const location = JSON.parse(saved);

          setSavedAddress(
            location.address ||
              t('No home location saved yet.', 'Wala pang naka-save na lokasyon ng tahanan.')
          );

          setSelectedPoint(parseSavedCoordinates(location) || null);
        } else {
          setSavedAddress(
            t('No home location saved yet.', 'Wala pang naka-save na lokasyon ng tahanan.')
          );
          setSelectedPoint(null);
        }
      } else {
        const profileLocation = await gttmsApi.getResidentLocation();

        setSavedAddress(
          profileLocation.house_address ||
            t('No home location saved yet.', 'Wala pang naka-save na lokasyon ng tahanan.')
        );

        const coordinates = parseSavedCoordinates(
          profileLocation.house_location
        );

        setSelectedPoint(coordinates || null);
      }
    } catch (error) {
      console.log('LOAD RESIDENT LOCATION ERROR:', error);

      Alert.alert(
        t('Unable to load location', 'Hindi ma-load ang lokasyon'),
        error.message
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSavedLocation();
  }, [isDemoMode]);

  // SAVE HOME LOCATION

  const saveLocation = async (latitude, longitude, address) => {
    setSaving(true);

    try {
      if (isDemoMode) {
        await AsyncStorage.setItem(
          '@gttms_demo_resident_location_v1',
          JSON.stringify({ latitude, longitude, address })
        );
      } else {
        await gttmsApi.saveResidentLocation({
          latitude,
          longitude,
          address,
        });
      }

      setSavedAddress(address);
      setSelectedPoint({ latitude, longitude });
      setPickerVisible(false);

      Alert.alert(
        t('Location Saved', 'Na-save ang Lokasyon'),
        t(
          'Your home location has been successfully updated.',
          'Matagumpay na na-update ang lokasyon ng inyong tahanan.'
        )
      );
    } catch (error) {
      console.log('SAVE RESIDENT LOCATION ERROR:', error);

      Alert.alert(
        t('Unable to save location', 'Hindi ma-save ang lokasyon'),
        error.message ||
          t(
            'Something went wrong while updating your home location.',
            'Nagkaroon ng problema habang ina-update ang lokasyon ng inyong tahanan.'
          )
      );
    } finally {
      setSaving(false);
    }
  };

  // USE LIVE LOCATION

  const handleLiveLocation = () => {
    Alert.alert(
      t('Use Live Location?', 'Gamitin ang Kasalukuyang Lokasyon?'),
      t(
        'GTTMS will access your phone GPS once to set your home location. Your current location will only be saved after confirmation.',
        'Gagamitin ng GTTMS ang GPS ng inyong telepono upang itakda ang lokasyon ng inyong tahanan. Isi-save lamang ito kapag nakumpirma ninyo.'
      ),
      [
        {
          text: t('Cancel', 'Kanselahin'),
          style: 'cancel',
        },
        {
          text: t('Continue', 'Magpatuloy'),
          onPress: async () => {
            try {
              setSaving(true);

              const permission =
                await Location.requestForegroundPermissionsAsync();

              if (permission.status !== 'granted') {
                Alert.alert(
                  t('Permission Required', 'Kailangan ng Pahintulot'),
                  t(
                    'Please allow location access to use Live Location.',
                    'Payagan ang access sa lokasyon upang magamit ang Kasalukuyang Lokasyon.'
                  )
                );
                return;
              }

              const result =
                await Location.getCurrentPositionAsync({
                  accuracy: Location.Accuracy.High,
                });

              const latitude = result.coords.latitude;
              const longitude = result.coords.longitude;

              const address = await getReadableAddress(
                latitude,
                longitude
              );

              Alert.alert(
                t('Confirm Home Location', 'Kumpirmahin ang Lokasyon ng Tahanan'),
                `${t(
                  'Save this location as your home address?',
                  'I-save ba ang lokasyong ito bilang address ng inyong tahanan?'
                )}\n\n${address}`,
                [
                  {
                    text: t('Cancel', 'Kanselahin'),
                    style: 'cancel',
                  },
                  {
                    text: t('Save Location', 'I-save ang Lokasyon'),
                    onPress: () =>
                      saveLocation(latitude, longitude, address),
                  },
                ]
              );
            } catch (error) {
              console.log('LIVE LOCATION ERROR:', error);

              Alert.alert(
                t('Location Error', 'Error sa Lokasyon'),
                error.message ||
                  t(
                    'Unable to get your current location.',
                    'Hindi makuha ang inyong kasalukuyang lokasyon.'
                  )
              );
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  // OPEN MAP PICKER AT CURRENT GPS POSITION

  const openPicker = async () => {
    if (pickerLocating) return;

    setPickerLocating(true);

    try {
      const permission =
        await Location.requestForegroundPermissionsAsync();

      if (permission.status !== 'granted') {
        Alert.alert(
          t('Location Permission Required', 'Kailangan ng Pahintulot sa Lokasyon'),
          t(
            'Please allow GTTMS to access your phone location so the map can start at your current position.',
            'Payagan ang GTTMS na gamitin ang lokasyon ng inyong telepono upang magsimula ang mapa sa inyong kasalukuyang kinaroroonan.'
          )
        );
        return;
      }

      let result = null;

      try {
        result = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
      } catch (gpsError) {
        console.log('CURRENT GPS ERROR:', gpsError);

        result = await Location.getLastKnownPositionAsync({
          maxAge: 60000,
          requiredAccuracy: 1000,
        });
      }

      if (!result?.coords) {
        Alert.alert(
          t('Unable to Get Your Location', 'Hindi Makuha ang Inyong Lokasyon'),
          t(
            'GTTMS could not get your current GPS position. Please check that your phone location is turned on and try again.',
            'Hindi makuha ng GTTMS ang inyong kasalukuyang GPS position. Tiyaking naka-on ang lokasyon ng inyong telepono at subukan muli.'
          )
        );
        return;
      }

      const point = {
        latitude: result.coords.latitude,
        longitude: result.coords.longitude,
      };

      addressRequestRef.current += 1;

      setPickerStartPoint(point);
      setSelectedPoint(point);
      setSelectedAddress('');
      setPickerLoading(true);
      setPickerVisible(true);

      const address = await getReadableAddress(
        point.latitude,
        point.longitude
      );

      setSelectedAddress(address);
      setPickerLoading(false);
    } catch (error) {
      console.log('OPEN LOCATION PICKER ERROR:', error);

      Alert.alert(
        t('Location Error', 'Error sa Lokasyon'),
        error.message ||
          t(
            'Unable to open the location picker.',
            'Hindi mabuksan ang pagpili ng lokasyon.'
          )
      );
    } finally {
      setPickerLocating(false);
    }
  };

  // MAP PICKER ADDRESS UPDATES

  const handlePickerMessage = async (event) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);

      if (
        message.type !== 'center' ||
        !Number.isFinite(message.latitude) ||
        !Number.isFinite(message.longitude)
      ) {
        return;
      }

      const point = {
        latitude: message.latitude,
        longitude: message.longitude,
      };

      setSelectedPoint(point);

      const requestId = ++addressRequestRef.current;

      setPickerLoading(true);

      const address = await getReadableAddress(
        point.latitude,
        point.longitude
      );

      if (requestId !== addressRequestRef.current) {
        return;
      }

      setSelectedAddress(address);
      setPickerLoading(false);
    } catch (error) {
      console.log('PICKER MESSAGE ERROR:', error);
      setPickerLoading(false);
    }
  };

  const closePicker = () => {
    addressRequestRef.current += 1;
    setPickerVisible(false);
    setPickerLoading(false);
  };

  const confirmPickedLocation = () => {
    if (!selectedPoint || !selectedAddress || pickerLoading) {
      Alert.alert(
        t('Please wait', 'Mangyaring Maghintay'),
        t(
          'The selected address is still being identified.',
          'Inaalam pa ang napiling address.'
        )
      );
      return;
    }

    Alert.alert(
      t('Confirm Home Location', 'Kumpirmahin ang Lokasyon ng Tahanan'),
      `${t(
        'Save this selected location?',
        'I-save ba ang napiling lokasyong ito?'
      )}\n\n${selectedAddress}`,
      [
        {
          text: t('Cancel', 'Kanselahin'),
          style: 'cancel',
        },
        {
          text: t('Save Location', 'I-save ang Lokasyon'),
          onPress: () =>
            saveLocation(
              selectedPoint.latitude,
              selectedPoint.longitude,
              selectedAddress
            ),
        },
      ]
    );
  };

  // UI

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Text style={[styles.backText, { color: textColor }]}>‹</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: textColor }]}>
          {t('My Location', 'Aking Lokasyon')}
        </Text>

        <View style={{ width: 42 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.blankArea} />

        <View style={styles.infoBox}>
          <Text style={styles.infoIcon}>ⓘ</Text>

          <Text style={styles.infoText}>
            {t(
              'GTTMS can use your location to estimate the time of arrival (ETA) of garbage trucks and trigger SMS alerts.',
              'Maaaring gamitin ng GTTMS ang inyong lokasyon upang tantiyahin ang oras ng pagdating (ETA) ng mga trak ng basura at magpadala ng mga alerto sa SMS.'
            )}
          </Text>
        </View>

        <Text style={[styles.sectionTitle, { color: textColor }]}>
          {t('Current Settings', 'Kasalukuyang mga Setting')}
        </Text>

        <View style={[styles.locationCard, { backgroundColor: card }]}>
          <View style={styles.locationCardTop}>
            <View style={styles.locationIcon}>
              <Text style={{ fontSize: 21 }}>⌖</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={[styles.cardLabel, { color: mutedColor }]}>
                {t('SAVED HOME ADDRESS', 'NAKA-SAVE NA ADDRESS NG TAHANAN')}
              </Text>

              {loading ? (
                <ActivityIndicator
                  color={GREEN}
                  style={{ alignSelf: 'flex-start', marginTop: 8 }}
                />
              ) : (
                <Text style={[styles.addressText, { color: textColor }]}>
                  {savedAddress ||
                    t(
                      'No home location saved yet.',
                      'Wala pang naka-save na lokasyon ng tahanan.'
                    )}
                </Text>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={loadSavedLocation}
            disabled={loading}
          >
            <Text style={styles.refreshText}>
              ↻  {loading
                ? t('Refreshing...', 'Nire-refresh...')
                : t('Refresh Saved Location', 'I-refresh ang Naka-save na Lokasyon')}
            </Text>
          </TouchableOpacity>
        </View>

        <Text
          style={[
            styles.sectionTitle,
            { color: textColor, marginTop: 25 },
          ]}
        >
          {t('Change Location Settings', 'Baguhin ang mga Setting ng Lokasyon')}
        </Text>

        <TouchableOpacity
          style={[styles.optionCard, { backgroundColor: card }]}
          onPress={handleLiveLocation}
          disabled={saving || pickerLocating}
          activeOpacity={0.8}
        >
          <View style={styles.optionIconGreen}>
            <Text style={styles.optionEmoji}>📍</Text>
          </View>

          <View style={styles.optionTextWrap}>
            <Text style={[styles.optionTitle, { color: textColor }]}>
              {t('Live Location', 'Kasalukuyang Lokasyon')}
            </Text>

            <Text style={[styles.optionDescription, { color: mutedColor }]}>
              {t(
                "Use your phone's GPS to set your home location.",
                'Gamitin ang GPS ng inyong telepono upang itakda ang lokasyon ng inyong tahanan.'
              )}
            </Text>
          </View>

          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.optionCard, { backgroundColor: card }]}
          onPress={openPicker}
          disabled={saving || pickerLocating}
          activeOpacity={0.8}
        >
          <View style={styles.optionIconBlue}>
            <Text style={styles.optionEmoji}>🗺️</Text>
          </View>

          <View style={styles.optionTextWrap}>
            <Text style={[styles.optionTitle, { color: textColor }]}>
              {t('Pick a Location', 'Pumili ng Lokasyon')}
            </Text>

            <Text style={[styles.optionDescription, { color: mutedColor }]}>
              {pickerLocating
                ? t(
                    'Getting your current location...',
                    'Kinukuha ang inyong kasalukuyang lokasyon...'
                  )
                : t(
                    'Manually select your home location on the map.',
                    'Manu-manong piliin ang lokasyon ng inyong tahanan sa mapa.'
                  )}
            </Text>
          </View>

          {pickerLocating ? (
            <ActivityIndicator color={GREEN} />
          ) : (
            <Text style={styles.chevron}>›</Text>
          )}
        </TouchableOpacity>

        {saving && (
          <View style={styles.savingRow}>
            <ActivityIndicator color={GREEN} />
            <Text style={[styles.savingText, { color: mutedColor }]}>
              {t('Saving your location...', 'Sine-save ang inyong lokasyon...')}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* LOCATION PICKER MODAL */}
      <Modal
        visible={pickerVisible}
        animationType="slide"
        onRequestClose={closePicker}
      >
        <SafeAreaView style={styles.pickerSafe}>
          <View style={styles.pickerHeader}>
            <TouchableOpacity
              onPress={closePicker}
              style={styles.pickerBack}
            >
              <Text style={styles.pickerBackText}>‹</Text>
            </TouchableOpacity>

            <Text style={styles.pickerTitle}>
              {t('Pick a Location', 'Pumili ng Lokasyon')}
            </Text>

            <View style={{ width: 38 }} />
          </View>

          <View style={styles.mapContainer}>
            {pickerStartPoint && (
              <WebView
                ref={webViewRef}
                originWhitelist={['*']}
                source={{
                  html: buildPickerHtml(
                    pickerStartPoint.latitude,
                    pickerStartPoint.longitude,
                    isTagalog
                  ),
                }}
                onMessage={handlePickerMessage}
                javaScriptEnabled
                domStorageEnabled
                setSupportMultipleWindows={false}
                style={{ flex: 1 }}
              />
            )}
          </View>

          <View style={styles.pickerFooter}>
            <Text style={styles.pickerHint}>
              {t(
                'Move the map until the pin is positioned at your home.',
                'Ilipat ang mapa hanggang maitapat ang pin sa inyong tahanan.'
              )}
            </Text>

            <Text style={styles.pickerAddress}>
              {pickerLoading
                ? t('Finding address...', 'Hinahanap ang address...')
                : selectedAddress ||
                  t(
                    'Select a point on the map.',
                    'Pumili ng punto sa mapa.'
                  )}
            </Text>

            <TouchableOpacity
              style={[
                styles.confirmButton,
                (!selectedAddress || pickerLoading || saving) &&
                  styles.disabledButton,
              ]}
              onPress={confirmPickedLocation}
              disabled={!selectedAddress || pickerLoading || saving}
            >
              <Text style={styles.confirmButtonText}>
                {saving
                  ? t('Saving...', 'Sine-save...')
                  : t('Confirm Location', 'Kumpirmahin ang Lokasyon')}
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 17,
  },
  backButton: {
    width: 42,
    height: 42,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 38,
    lineHeight: 42,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 35,
  },
  blankArea: {
    height: 125,
  },
  infoBox: {
    backgroundColor: '#E8F4EC',
    borderRadius: 14,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 27,
  },
  infoIcon: {
    color: GREEN,
    fontSize: 20,
    fontWeight: '800',
    marginRight: 10,
  },
  infoText: {
    flex: 1,
    color: '#315B40',
    fontSize: 12,
    lineHeight: 19,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  locationCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
  },
  locationCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  locationIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: '#E8F4EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardLabel: {
    fontSize: 9,
    letterSpacing: 1,
    fontWeight: '800',
    marginBottom: 7,
  },
  addressText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  refreshButton: {
    borderTopWidth: 1,
    borderTopColor: '#E7ECE8',
    marginTop: 15,
    paddingTop: 13,
  },
  refreshText: {
    color: GREEN,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 15,
    marginBottom: 12,
    elevation: 2,
  },
  optionIconGreen: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: '#E8F4EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionIconBlue: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: '#E8F0FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionEmoji: {
    fontSize: 21,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 11,
    lineHeight: 16,
  },
  chevron: {
    fontSize: 28,
    color: '#9BA69F',
    marginLeft: 8,
  },
  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    gap: 9,
  },
  savingText: {
    fontSize: 12,
  },
  pickerSafe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  pickerHeader: {
    height: 55,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  pickerBack: {
    width: 38,
  },
  pickerBackText: {
    fontSize: 36,
    color: DARK,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: DARK,
  },
  mapContainer: {
    flex: 1,
  },
  pickerFooter: {
    padding: 17,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E7ECE8',
  },
  pickerHint: {
    fontSize: 11,
    color: MUTED,
    marginBottom: 8,
  },
  pickerAddress: {
    fontSize: 13,
    color: DARK,
    fontWeight: '700',
    lineHeight: 19,
    marginBottom: 14,
  },
  confirmButton: {
    backgroundColor: GREEN,
    paddingVertical: 15,
    borderRadius: 13,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.45,
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});