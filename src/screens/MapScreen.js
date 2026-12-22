import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import * as Location from 'expo-location';
import { WebView } from 'react-native-webview';

import { COLORS } from '../theme/colors';
import { USER_ROLES } from '../models/gttmsData';

import {
  GttmsOutlinedActionButton,
  GttmsPrimaryButton,
} from '../components/GttmsComponents';

import { gttmsApi } from '../services/apiClient';

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function getStopCode(index) {
  if (index < 26) {
    return String.fromCharCode(65 + index);
  }

  return String(index + 1);
}

function formatTime(time) {
  if (!time) return '--';

  const parts = time.split(':');
  const hours = Number(parts[0]);
  const minutes = parts[1] || '00';

  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;

  return `${displayHour}:${minutes} ${period}`;
}

function formatDate(date) {
  if (!date) return 'No collection date';

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return parsed.toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function getDistanceInMeters(first, second) {
  const toRadians = value => (value * Math.PI) / 180;
  const earthRadius = 6371000;

  const latitudeDifference = toRadians(
    second.latitude - first.latitude
  );

  const longitudeDifference = toRadians(
    second.longitude - first.longitude
  );

  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);

  const a =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;

  return earthRadius * 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  );
}

// --------------------------------------------------
// RESIDENT GPS FILTER SETTINGS
// --------------------------------------------------

const MAX_RESIDENT_ACCURACY = 35;
const MIN_RESIDENT_MOVEMENT = 4;
const MAX_RESIDENT_SPEED = 12;
const MIN_JUMP_DISTANCE = 60;

// --------------------------------------------------
// DYNAMIC LEAFLET MAP
// --------------------------------------------------

function buildMapHtml(pickupSpots = []) {
  const mapStops = pickupSpots.map((spot, index) => ({
    code: getStopCode(index),
    name: spot.spot_name,
    latitude: Number(spot.latitude),
    longitude: Number(spot.longitude),
    order: spot.spot_order,
  }));

  return `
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

.leaflet-control-attribution {
  display: none !important;
}

.map-credit {
  position: absolute;
  bottom: 5px;
  left: 5px;
  z-index: 1000;
  background: rgba(255, 255, 255, 0.85);
  padding: 3px 6px;
  border-radius: 4px;
  font-family: Arial, sans-serif;
  font-size: 10px;
  color: #333333;
  pointer-events: none;
  user-select: none;
}

.leaflet-popup-content-wrapper {
  border-radius: 10px;
}

.leaflet-popup-content {
  font-size: 13px;
  line-height: 1.5;
}

/* RESIDENT LOCATION MARKER */

.resident-marker-icon {
  background: transparent;
  border: none;
}

/* LIVE TRUCK MARKER */

.truck-marker-icon {
  background: transparent;
  border: none;
}

.truck-marker-shell {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: #1677E8;
  border: 3px solid #FFFFFF;
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
}

.truck-marker-glyph {
  display: inline-block;
  font-size: 25px;
  line-height: 1;
  transform-origin: center center;
  transition: transform 0.35s ease;
}

.truck-marker-pulse {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: rgba(22, 119, 232, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
</head>

<body>
<div id="map"></div>

<div class="map-credit">
  © OpenStreetMap contributors
</div>

<script>
const stops = ${JSON.stringify(mapStops)};

let map = null;
let residentMarker = null;
let residentAccuracyCircle = null;
let residentAnimationFrame = null;
let truckMarker = null;

// --------------------------------------------------
// WEBVIEW MESSAGE
// --------------------------------------------------

function sendMessage(message) {
  try {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(String(message));
    }
  } catch (error) {
    console.log(error);
  }
}

// --------------------------------------------------
// RESIDENT LOCATION MARKER
// SMOOTH ANIMATION
// --------------------------------------------------

window.updateResidentLocation = function(
  latitude,
  longitude,
  accuracy,
  shouldCenter
) {
  try {
    if (!map) return;

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return;
    }

    const target = L.latLng(latitude, longitude);

    if (!residentMarker) {
      residentMarker = L.circleMarker(target, {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#2583E8',
        fillOpacity: 1
      }).addTo(map);

      residentMarker.bindPopup('Your current location');

    } else {
      // Cancel any unfinished animation.
      if (residentAnimationFrame) {
        cancelAnimationFrame(residentAnimationFrame);
        residentAnimationFrame = null;
      }

      const start = residentMarker.getLatLng();

      const startLatitude = start.lat;
      const startLongitude = start.lng;

      const startTime = performance.now();
      const duration = 750;

      function animateMarker(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Smooth ease-out movement.
        const easedProgress =
          1 - Math.pow(1 - progress, 3);

        const currentLatitude =
          startLatitude +
          (latitude - startLatitude) * easedProgress;

        const currentLongitude =
          startLongitude +
          (longitude - startLongitude) * easedProgress;

        residentMarker.setLatLng([
          currentLatitude,
          currentLongitude
        ]);

        if (progress < 1) {
          residentAnimationFrame =
            requestAnimationFrame(animateMarker);
        } else {
          residentAnimationFrame = null;
        }
      }

      residentAnimationFrame =
        requestAnimationFrame(animateMarker);
    }

    if (
      Number.isFinite(accuracy) &&
      accuracy > 0
    ) {
      if (!residentAccuracyCircle) {
        residentAccuracyCircle = L.circle(target, {
          radius: accuracy,
          color: '#2583E8',
          weight: 1,
          opacity: 0.4,
          fillColor: '#2583E8',
          fillOpacity: 0.10
        }).addTo(map);
      } else {
        residentAccuracyCircle.setLatLng(target);
        residentAccuracyCircle.setRadius(accuracy);
      }
    }

    // Only center on the first fix or when Recenter is pressed.
    if (shouldCenter) {
      map.setView(target, 18, {
        animate: true
      });
    }

  } catch (error) {
    sendMessage(
      'RESIDENT MARKER ERROR: ' + error.message
    );
  }
};

// --------------------------------------------------
// LIVE TRUCK MARKER
// --------------------------------------------------

window.updateTruckLocation = function(
  latitude,
  longitude,
  bearing,
  truckLabel
) {
  try {
    if (!map) return;

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      return;
    }

    const position = [latitude, longitude];

    const safeBearing = Number.isFinite(bearing)
      ? bearing
      : 0;

    const safeLabel = String(
      truckLabel || 'Garbage Truck'
    );

    const icon = L.divIcon({
      className: 'truck-marker-icon',
      html: \`
        <div class="truck-marker-pulse">
          <div class="truck-marker-shell">
            <span
              class="truck-marker-glyph"
              style="transform: rotate(\${safeBearing}deg)"
            >🚛</span>
          </div>
        </div>
      \`,
      iconSize: [58, 58],
      iconAnchor: [29, 29]
    });

    if (!truckMarker) {
      truckMarker = L.marker(position, {
        icon,
        zIndexOffset: 1000,
        riseOnHover: true
      }).addTo(map);

      const popup = document.createElement('div');
      const heading = document.createElement('b');

      heading.textContent = safeLabel;

      const status = document.createElement('div');
      status.textContent = 'Live GPS location';

      popup.appendChild(heading);
      popup.appendChild(status);

      truckMarker.bindPopup(popup);

      sendMessage('LIVE TRUCK MARKER CREATED');

    } else {
      truckMarker.setLatLng(position);
      truckMarker.setIcon(icon);

      const popup = document.createElement('div');
      const heading = document.createElement('b');

      heading.textContent = safeLabel;

      const status = document.createElement('div');
      status.textContent = 'Live GPS location';

      popup.appendChild(heading);
      popup.appendChild(status);

      truckMarker.setPopupContent(popup);
    }

  } catch (error) {
    sendMessage(
      'TRUCK MARKER ERROR: ' + error.message
    );
  }
};

// --------------------------------------------------
// CLEAR TRUCK MARKER
// --------------------------------------------------

window.clearTruckLocation = function() {
  try {
    if (map && truckMarker) {
      map.removeLayer(truckMarker);
      truckMarker = null;
    }
  } catch (error) {
    sendMessage(
      'TRUCK MARKER CLEAR ERROR: ' + error.message
    );
  }
};

// --------------------------------------------------
// INITIALIZE MAP
// --------------------------------------------------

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

    map = L.map(mapElement, {
      zoomControl: true,
      attributionControl: false
    });

    const tileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      }
    );

    tileLayer.on('tileerror', function() {
      sendMessage('OPENSTREETMAP TILE ERROR');
    });

    tileLayer.on('load', function() {
      sendMessage('OPENSTREETMAP TILES LOADED');
    });

    tileLayer.addTo(map);

    if (validStops.length === 0) {
      map.setView([14.5739, 121.1112], 15);
      sendMessage('MAP LOADED - NO PICKUP SPOTS');
    } else {
      const coordinates = validStops.map(stop => [
        stop.latitude,
        stop.longitude
      ]);

      if (coordinates.length > 1) {
        L.polyline(coordinates, {
          color: '#1769AA',
          weight: 5,
          opacity: 0.95
        }).addTo(map);
      }

      validStops.forEach(stop => {
        const marker = L.circleMarker(
          [stop.latitude, stop.longitude],
          {
            radius: 9,
            color: '#FFFFFF',
            weight: 3,
            fillColor: '#F28C28',
            fillOpacity: 1
          }
        ).addTo(map);

        const popup = document.createElement('div');

        const heading = document.createElement('b');
        heading.textContent = 'Pickup Point ' + stop.code;

        const name = document.createElement('div');
        name.textContent = stop.name;

        popup.appendChild(heading);
        popup.appendChild(name);

        marker.bindPopup(popup);
      });

      if (coordinates.length === 1) {
        map.setView(coordinates[0], 16);
      } else {
        map.fitBounds(coordinates, {
          padding: [35, 35]
        });
      }
    }

    setTimeout(function() {
      map.invalidateSize();

      sendMessage(
        'GTTMS MAP INITIALIZED - ' +
        validStops.length +
        ' DATABASE PICKUP SPOTS'
      );

      sendMessage('MAP_READY');

    }, 1000);

  } catch (error) {
    sendMessage(
      'MAP INITIALIZATION FAILED: ' + error.message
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
}

// --------------------------------------------------
// MAP SCREEN
// --------------------------------------------------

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

  // Route data.
  const [routeData, setRouteData] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(true);
  const [routeError, setRouteError] = useState('');

  // Map and resident GPS.
  const webViewRef = useRef(null);
  const locationWatcherRef = useRef(null);

  const hasCenteredResident = useRef(false);
  const lastRecenterToken = useRef(0);
  const lastGeocodedLocation = useRef(null);
  const lastAcceptedResidentLocation = useRef(null);

  const [residentLocation, setResidentLocation] = useState(null);

  const [residentLocationStatus, setResidentLocationStatus] =
    useState('Getting your location...');

  const [residentAddress, setResidentAddress] = useState(
    'Finding nearby street...'
  );

  const [mapReady, setMapReady] = useState(false);
  const [recenterToken, setRecenterToken] = useState(0);

  // Live truck location.
  const [liveTruck, setLiveTruck] = useState(null);
  const [truckLocationStatus, setTruckLocationStatus] =
    useState('Waiting for truck GPS...');

  const isDriver = state.userRole === USER_ROLES.DRIVER;
  const isResident = state.userRole === USER_ROLES.RESIDENT;

  // --------------------------------------------------
  // LOAD ROUTE DATA FROM SUPABASE
  // --------------------------------------------------

  useEffect(() => {
    let isMounted = true;

    async function loadRoute() {
      setLoadingRoute(true);
      setRouteError('');

      try {
        const result = await gttmsApi.getRouteData(2);

        if (!result.connected) {
          throw new Error(
            result.error || 'Unable to load route data.'
          );
        }

        if (isMounted) {
          setRouteData(result.data);

          console.log(
            'GTTMS MAP DATABASE DATA:',
            result.data
          );

          console.log(
            'GTTMS MAP PICKUP SPOTS:',
            result.data.pickupSpots
          );
        }
      } catch (error) {
        console.log('GTTMS MAP DATABASE ERROR:', error);

        if (isMounted) {
          setRouteError(error.message);
        }
      } finally {
        if (isMounted) {
          setLoadingRoute(false);
        }
      }
    }

    loadRoute();

    return () => {
      isMounted = false;
    };
  }, []);

  // --------------------------------------------------
  // RESIDENT LOCATION PERMISSION AND GPS WATCHER
  // WITH ACCURACY AND JUMP FILTERS
  // --------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    lastAcceptedResidentLocation.current = null;

    function acceptResidentLocation(location) {
      if (cancelled || !location?.coords) {
        return;
      }

      const {
        latitude,
        longitude,
        accuracy,
      } = location.coords;

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        console.log('RESIDENT GPS: Invalid coordinates ignored.');
        return;
      }

      // Reject readings with unreliable accuracy.
      if (
        !Number.isFinite(accuracy) ||
        accuracy <= 0 ||
        accuracy > MAX_RESIDENT_ACCURACY
      ) {
        console.log(
          'RESIDENT GPS: Poor accuracy ignored:',
          accuracy
        );

        setResidentLocationStatus(
          'GPS signal is weak. Finding a more accurate location...'
        );

        return;
      }

      const currentCoordinates = {
        latitude,
        longitude,
      };

      const previous = lastAcceptedResidentLocation.current;

      if (previous) {
        const distance = getDistanceInMeters(
          previous.coordinates,
          currentCoordinates
        );

        const currentTimestamp =
          Number(location.timestamp) || Date.now();

        const elapsedSeconds = Math.max(
          (currentTimestamp - previous.timestamp) / 1000,
          1
        );

        // Ignore sudden movements that cannot reasonably be real.
        const maximumAllowedDistance = Math.max(
          MIN_JUMP_DISTANCE,
          elapsedSeconds * MAX_RESIDENT_SPEED
        );

        if (distance > maximumAllowedDistance) {
          console.log(
            'RESIDENT GPS: Sudden location jump ignored.',
            {
              distance: Math.round(distance),
              allowed: Math.round(maximumAllowedDistance),
              accuracy,
            }
          );

          setResidentLocationStatus(
            'Filtering an inaccurate GPS reading...'
          );

          return;
        }

        // Ignore tiny GPS fluctuations while stationary.
        if (distance < MIN_RESIDENT_MOVEMENT) {
          setResidentLocationStatus(
            'Your location is active.'
          );

          return;
        }
      }

      lastAcceptedResidentLocation.current = {
        coordinates: currentCoordinates,
        timestamp: Number(location.timestamp) || Date.now(),
      };

      setResidentLocation(location);

      setResidentLocationStatus(
        'Your location is active.'
      );

      console.log(
        'RESIDENT GPS: Accepted location:',
        {
          latitude,
          longitude,
          accuracy,
        }
      );
    }

    async function startResidentLocation() {
      if (!isResident) {
        setResidentLocation(null);
        setResidentLocationStatus(
          'Location is resident-only.'
        );
        return;
      }

      try {
        setResidentLocationStatus(
          'Requesting location permission...'
        );

        const permission =
          await Location.requestForegroundPermissionsAsync();

        if (cancelled) return;

        if (permission.status !== 'granted') {
          setResidentLocationStatus(
            'Location permission denied.'
          );
          return;
        }

        setResidentLocationStatus(
          'Finding an accurate GPS location...'
        );

        // Initial GPS fix.
        try {
          const initialLocation =
            await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
            });

          if (!cancelled) {
            acceptResidentLocation(initialLocation);
          }
        } catch (error) {
          console.log(
            'RESIDENT INITIAL GPS ERROR:',
            error
          );
        }

        if (cancelled) return;

        // Continuous GPS updates.
        const watcher = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 3,
          },
          location => {
            acceptResidentLocation(location);
          }
        );

        if (cancelled) {
          watcher.remove();
        } else {
          locationWatcherRef.current = watcher;
        }

      } catch (error) {
        console.log(
          'RESIDENT LOCATION ERROR:',
          error
        );

        if (!cancelled) {
          setResidentLocationStatus(
            'Unable to get your location.'
          );
        }
      }
    }

    startResidentLocation();

    return () => {
      cancelled = true;

      if (locationWatcherRef.current) {
        locationWatcherRef.current.remove();
        locationWatcherRef.current = null;
      }

      lastAcceptedResidentLocation.current = null;
    };
  }, [isResident]);

  // --------------------------------------------------
  // RESIDENT STREET / AREA LABEL
  // NO HOUSE NUMBER
  // --------------------------------------------------

  useEffect(() => {
    if (!isResident || !residentLocation) return;

    const latitude = residentLocation.coords.latitude;
    const longitude = residentLocation.coords.longitude;

    const currentCoordinates = {
      latitude,
      longitude,
    };

    if (lastGeocodedLocation.current) {
      const distance = getDistanceInMeters(
        lastGeocodedLocation.current,
        currentCoordinates
      );

      if (distance < 100) {
        return;
      }
    }

    lastGeocodedLocation.current = currentCoordinates;

    let cancelled = false;

    async function getResidentAddress() {
      try {
        const results = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });

        if (cancelled || !results?.length) return;

        const address = results[0];

        const street = address.street || '';

        const district =
          address.district ||
          address.subregion ||
          '';

        const city =
          address.city ||
          address.region ||
          '';

        const parts = [...new Set(
          [street, district, city]
            .map(value => value?.trim())
            .filter(Boolean)
        )];

        if (!cancelled) {
          setResidentAddress(
            parts.length > 0
              ? parts.join(', ')
              : 'Nearby location'
          );
        }

      } catch (error) {
        console.log(
          'RESIDENT REVERSE GEOCODING ERROR:',
          error
        );

        if (!cancelled) {
          setResidentAddress('My Location');
        }
      }
    }

    getResidentAddress();

    return () => {
      cancelled = true;
    };
  }, [
    isResident,
    residentLocation?.coords?.latitude,
    residentLocation?.coords?.longitude,
  ]);

  // --------------------------------------------------
  // SEND RESIDENT GPS TO LEAFLET
  // --------------------------------------------------

  useEffect(() => {
    if (
      !isResident ||
      !mapReady ||
      !residentLocation
    ) {
      return;
    }

    const latitude =
      residentLocation.coords.latitude;

    const longitude =
      residentLocation.coords.longitude;

    const accuracy =
      residentLocation.coords.accuracy || 20;

    const shouldCenter =
      !hasCenteredResident.current ||
      recenterToken !== lastRecenterToken.current;

    if (shouldCenter) {
      hasCenteredResident.current = true;
      lastRecenterToken.current = recenterToken;
    }

    const javascript = `
      if (window.updateResidentLocation) {
        window.updateResidentLocation(
          ${latitude},
          ${longitude},
          ${accuracy},
          ${shouldCenter}
        );
      }
      true;
    `;

    webViewRef.current?.injectJavaScript(javascript);

  }, [
    isResident,
    mapReady,
    residentLocation,
    recenterToken,
  ]);

  // --------------------------------------------------
  // DATABASE DATA
  // --------------------------------------------------

  const pickupSpots = routeData?.pickupSpots || [];
  const route = routeData?.route;
  const assignedTruck = routeData?.assignedTruck;
  const truck = assignedTruck?.truck;
  const schedules = routeData?.schedules || [];

  const routeName = route?.route_name || 'Route A';

  const truckName = truck
    ? `Truck ${truck.truck_id}`
    : 'No Assigned Truck';

  const truckPlate =
    truck?.plate_number || 'Not assigned';

  // --------------------------------------------------
  // FETCH LIVE TRUCK LOCATION
  // RESIDENTS ONLY - EVERY 5 SECONDS
  // --------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    let interval = null;

    if (!isResident) {
      setLiveTruck(null);
      setTruckLocationStatus('Resident-only live tracking.');
      return;
    }

    async function loadLiveTruck() {
      try {
        const trucks = await gttmsApi.getLiveTrucks();

        if (cancelled) return;

        const truckId = assignedTruck?.truck?.truck_id;

        let matchingTruck = null;

        if (truckId != null) {
          matchingTruck = (trucks || []).find(
            item =>
              Number(item.truck_id) === Number(truckId)
          );
        }

        // Fallback: match the route if the assigned truck ID
        // is not available in the route data.
        if (!matchingTruck && routeName) {
          matchingTruck = (trucks || []).find(
            item =>
              String(item.route_name || '').toLowerCase() ===
              String(routeName).toLowerCase()
          );
        }

        if (matchingTruck) {
          setLiveTruck(matchingTruck);
          setTruckLocationStatus('Truck location is live.');
        } else {
          setLiveTruck(null);
          setTruckLocationStatus(
            'Waiting for the driver to share GPS.'
          );
        }

      } catch (error) {
        console.log('LIVE TRUCK FETCH ERROR:', error);

        if (!cancelled) {
          setTruckLocationStatus(
            'Unable to retrieve truck GPS.'
          );
        }
      }
    }

    loadLiveTruck();

    interval = setInterval(loadLiveTruck, 5000);

    return () => {
      cancelled = true;

      if (interval) {
        clearInterval(interval);
      }
    };
  }, [
    isResident,
    assignedTruck?.truck?.truck_id,
    routeName,
  ]);

  // --------------------------------------------------
  // SEND LIVE TRUCK POSITION TO LEAFLET
  // --------------------------------------------------

  useEffect(() => {
    if (!mapReady || !isResident) {
      return;
    }

    if (!liveTruck) {
      webViewRef.current?.injectJavaScript(`
        if (window.clearTruckLocation) {
          window.clearTruckLocation();
        }
        true;
      `);

      return;
    }

    const latitude = Number(liveTruck.latitude);
    const longitude = Number(liveTruck.longitude);

    const bearing =
      liveTruck.bearing == null
        ? 0
        : Number(liveTruck.bearing);

    const truckLabel = [
      liveTruck.plate_number ||
        `Truck ${liveTruck.truck_id || ''}`,
      'Live location'
    ].join(' • ');

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return;
    }

    const javascript = `
      if (window.updateTruckLocation) {
        window.updateTruckLocation(
          ${latitude},
          ${longitude},
          ${Number.isFinite(bearing) ? bearing : 0},
          ${JSON.stringify(truckLabel)}
        );
      }
      true;
    `;

    webViewRef.current?.injectJavaScript(javascript);

  }, [
    mapReady,
    isResident,
    liveTruck,
  ]);

  // --------------------------------------------------
  // THEME
  // --------------------------------------------------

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

  // --------------------------------------------------
  // ROUTE AND TRUCK DISPLAY DATA
  // --------------------------------------------------

  const validPickupSpots = pickupSpots.filter(
    spot =>
      Number.isFinite(Number(spot.latitude)) &&
      Number.isFinite(Number(spot.longitude))
  );

  const activeSchedule =
    schedules.find(
      schedule => schedule.status === 'scheduled'
    ) ||
    schedules[0] ||
    null;

  const scheduleDate = activeSchedule
    ? formatDate(activeSchedule.collection_date)
    : 'No scheduled collection';

  const scheduleTime = activeSchedule
    ? `${formatTime(activeSchedule.start_time)} - ${formatTime(activeSchedule.end_time)}`
    : 'No collection time';

  // --------------------------------------------------
  // DRIVER STOP PROGRESS
  // --------------------------------------------------

  const totalStops = validPickupSpots.length;

  const currentIndex = Math.max(
    0,
    Number(state.currentStopIndex) || 0
  );

  const routeCompleted =
    totalStops > 0 && currentIndex >= totalStops;

  const safeIdx = Math.min(
    currentIndex,
    Math.max(totalStops - 1, 0)
  );

  const activeStop = routeCompleted
    ? null
    : validPickupSpots[safeIdx] || null;

  const nextStop =
    activeStop && safeIdx + 1 < totalStops
      ? validPickupSpots[safeIdx + 1]
      : null;

  const completedStops = Math.min(
    currentIndex,
    totalStops
  );

  const routePercent = totalStops > 0
    ? Math.round(
        (completedStops / totalStops) * 100
      )
    : 0;

  // --------------------------------------------------
  // MAP HTML
  // --------------------------------------------------

  const mapHtml = buildMapHtml(validPickupSpots);

  // --------------------------------------------------
  // REPORT ISSUE
  // --------------------------------------------------

  const handleSendIssue = async () => {
    const clean =
      issueText.trim() ||
      'West Bank Rd. traffic / road delay';

    try {
      const result = await gttmsApi.submitIssueReport({
        stopCode: activeStop
          ? getStopCode(safeIdx)
          : 'Route',
        description: clean,
      });

      if (!result.connected) {
        setIssueNote(
          'Unable to send issue report. REST API unavailable.'
        );
        return;
      }

      setIssueNote(`Issue logged: ${clean}`);
      setIssueText('');
      setShowIssueModal(false);

    } catch (error) {
      console.log('ISSUE REPORT ERROR:', error);

      setIssueNote(
        'Unable to send issue report. Please try again.'
      );
    }
  };

  // --------------------------------------------------
  // RECENTER RESIDENT MAP
  // --------------------------------------------------

  const handleRecenterResident = () => {
    if (!residentLocation) {
      setResidentLocationStatus(
        'Waiting for your GPS location...'
      );
      return;
    }

    setRecenterToken(value => value + 1);
  };

  // --------------------------------------------------
  // SCREEN
  // --------------------------------------------------

  return (
    <View style={styles.root}>
      <WebView
        ref={webViewRef}
        source={{ html: mapHtml }}
        style={styles.map}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        mixedContentMode="compatibility"
        onLoadStart={() => {
          setMapReady(false);
        }}
        onLoadEnd={() => {
          console.log(
            'GTTMS WEBVIEW FINISHED LOADING'
          );
        }}
        onMessage={event => {
          const message = event.nativeEvent.data;

          console.log(
            'GTTMS MAP MESSAGE:',
            message
          );

          if (message === 'MAP_READY') {
            setMapReady(true);
          }
        }}
        onError={event => {
          console.log(
            'MAP WEBVIEW ERROR:',
            event.nativeEvent
          );
        }}
        onHttpError={event => {
          console.log(
            'MAP HTTP ERROR:',
            event.nativeEvent
          );
        }}
      />

      {/* RESIDENT LOCATION BUTTON */}
      {isResident && (
        <TouchableOpacity
          style={styles.myLocationButton}
          activeOpacity={0.85}
          onPress={handleRecenterResident}
        >
          <View style={styles.myLocationDot} />

          <Text
            style={styles.myLocationText}
            numberOfLines={1}
          >
            {residentLocation
              ? residentAddress
              : residentLocationStatus}
          </Text>
        </TouchableOpacity>
      )}

      {/* DRIVER GPS STATUS */}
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

      {/* BOTTOM SHEET */}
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
        ) : (
          <View
            style={[
              styles.sheetCard,
              { backgroundColor: cardBg },
            ]}
          >
            <TouchableOpacity
              style={styles.handleHit}
              onPress={onToggleSheet}
              activeOpacity={0.8}
            >
              <View style={styles.grabHandle} />
            </TouchableOpacity>

            {/* LOADING */}
            {loadingRoute ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator
                  size="large"
                  color={COLORS.brandBlue}
                />

                <Text
                  style={[
                    styles.loadingText,
                    { color: textPrimary },
                  ]}
                >
                  Loading route from database...
                </Text>
              </View>
            ) : routeError ? (
              <View style={styles.loadingBox}>
                <Text style={styles.errorText}>
                  Unable to load route data.
                </Text>

                <Text
                  style={[
                    styles.footerNote,
                    { color: slateLabel },
                  ]}
                >
                  {routeError}
                </Text>
              </View>
            ) : totalStops === 0 ? (
              <View style={styles.loadingBox}>
                <Text style={styles.errorText}>
                  No pickup spots found.
                </Text>

                <Text
                  style={[
                    styles.footerNote,
                    { color: slateLabel },
                  ]}
                >
                  Add pickup spots to this route in Supabase.
                </Text>
              </View>
            ) : isDriver ? (

              // DRIVER PANEL

              !state.isRouteStarted ? (
                <View>
                  <Text style={styles.blueHeading}>
                    {routeName}
                  </Text>

                  <Text
                    style={[
                      styles.driverAddress,
                      { color: textPrimary },
                    ]}
                  >
                    West Bank Road, San Andres, Cainta, Rizal
                  </Text>

                  <Text
                    style={[
                      styles.metaLabel,
                      { color: slateLabel },
                    ]}
                  >
                    {totalStops} pickup spots loaded from database
                  </Text>

                  <Text
                    style={[
                      styles.metaLabel,
                      { color: slateLabel },
                    ]}
                  >
                    Assigned: {truckName} ({truckPlate})
                  </Text>

                  <View style={styles.spacer14} />

                  <GttmsPrimaryButton
                    text="Start Route"
                    onPress={onStartRoute}
                    trailingPlay
                  />
                </View>
              ) : routeCompleted ? (
                <View>
                  <Text style={styles.blueHeading}>
                    Route Completed!
                  </Text>

                  <Text
                    style={[
                      styles.stopHeadline,
                      { color: textPrimary },
                    ]}
                  >
                    All {totalStops} pickup spots have been collected.
                  </Text>

                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>
                      {completedStops} of {totalStops} stops collected
                    </Text>

                    <Text style={styles.progressLabel}>
                      100%
                    </Text>
                  </View>

                  <View style={styles.linearTrack}>
                    <View
                      style={[
                        styles.linearFill,
                        { width: '100%' },
                      ]}
                    />
                  </View>

                  <Text
                    style={[
                      styles.footerNote,
                      { color: slateLabel },
                    ]}
                  >
                    Route pickup points completed.
                  </Text>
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
                      {getStopCode(safeIdx)}
                    </Text>
                  </Text>

                  <Text
                    style={[
                      styles.stopHeadline,
                      { color: textPrimary },
                    ]}
                  >
                    {activeStop?.spot_name}
                  </Text>

                  <View style={styles.divider} />

                  <Text
                    style={[
                      styles.nextStopText,
                      { color: textPrimary },
                    ]}
                  >
                    {nextStop
                      ? `Next: Spot ${getStopCode(safeIdx + 1)} | ${nextStop.spot_name}`
                      : 'Next: Final pickup spot completed'}
                  </Text>

                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>
                      {completedStops} of {totalStops} stops collected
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
              )

            ) : (

              // RESIDENT PANEL

              <View>
                <View style={styles.residentHeader}>
                  <View style={styles.residentTruckIcon}>
                    <Text style={styles.residentTruckIconText}>
                      🚛
                    </Text>
                  </View>

                  <View style={styles.residentTruckInfo}>
                    <Text
                      style={[
                        styles.residentTruckName,
                        { color: textPrimary },
                      ]}
                    >
                      {truckName}
                    </Text>

                    <Text
                      style={[
                        styles.residentPlate,
                        { color: slateLabel },
                      ]}
                    >
                      {truckPlate}
                    </Text>
                  </View>

                  <View style={styles.routeBadge}>
                    <Text style={styles.routeBadgeText}>
                      {routeName}
                    </Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <Text
                  style={[
                    styles.residentSectionLabel,
                    { color: slateLabel },
                  ]}
                >
                  LIVE TRUCK STATUS
                </Text>

                <Text
                  style={[
                    styles.residentScheduleTime,
                    {
                      color: liveTruck
                        ? COLORS.onlineGreen
                        : slateLabel,
                    },
                  ]}
                >
                  {truckLocationStatus}
                </Text>

                <View style={styles.divider} />

                <Text
                  style={[
                    styles.residentSectionLabel,
                    { color: slateLabel },
                  ]}
                >
                  NEXT COLLECTION
                </Text>

                <Text
                  style={[
                    styles.residentScheduleDate,
                    { color: textPrimary },
                  ]}
                >
                  {scheduleDate}
                </Text>

                <Text
                  style={[
                    styles.residentScheduleTime,
                    { color: COLORS.brandBlue },
                  ]}
                >
                  {scheduleTime}
                </Text>

                <View style={styles.residentWasteRow}>
                  <Text
                    style={[
                      styles.residentWasteLabel,
                      { color: slateLabel },
                    ]}
                  >
                    WASTE TYPE
                  </Text>

                  <Text
                    style={[
                      styles.residentWasteType,
                      { color: textPrimary },
                    ]}
                  >
                    {activeSchedule?.waste_type || 'Not specified'}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>

      {/* REPORT ISSUE MODAL */}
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
              Log traffic delays, blocked alleys, or truck issues
              on West Bank Road via REST API:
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

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#E5E7EB',
  },

  map: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#E5E7EB',
  },

  // RESIDENT LOCATION BUTTON
  myLocationButton: {
    position: 'absolute',
    top: 42,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    elevation: 6,
    zIndex: 20,
    maxWidth: '85%',
  },

  myLocationDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#2583E8',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  myLocationText: {
    color: '#202124',
    fontSize: 13,
    fontWeight: '800',
  },

  // DRIVER GPS STATUS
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

  // BOTTOM SHEET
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
    paddingVertical: 5,
    paddingHorizontal: 20,
  },

  grabHandle: {
    width: 64,
    height: 7,
    borderRadius: 8,
    backgroundColor: COLORS.handleGrey,
    borderWidth: 1,
    borderColor: COLORS.borderGrey,
  },

  // DRIVER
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

  scheduleDate: {
    marginTop: 6,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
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
    textAlign: 'center',
    marginTop: 6,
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
    width: '100%',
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

  // RESIDENT PANEL
  residentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },

  residentTruckIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(35, 115, 220, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  residentTruckIconText: {
    fontSize: 23,
  },

  residentTruckInfo: {
    flex: 1,
    marginLeft: 11,
  },

  residentTruckName: {
    fontSize: 17,
    fontWeight: '900',
  },

  residentPlate: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },

  routeBadge: {
    backgroundColor: COLORS.brandBlue,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7,
  },

  routeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },

  residentSectionLabel: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginBottom: 5,
  },

  residentScheduleDate: {
    fontSize: 16,
    fontWeight: '900',
  },

  residentScheduleTime: {
    fontSize: 17,
    fontWeight: '900',
    marginTop: 3,
  },

  residentWasteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },

  residentWasteLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },

  residentWasteType: {
    fontSize: 13,
    fontWeight: '900',
  },

  // LOADING AND ERRORS
  loadingBox: {
    alignItems: 'center',
    paddingVertical: 20,
  },

  loadingText: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '700',
  },

  errorText: {
    color: '#D32F2F',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },

  // ISSUE MODAL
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
