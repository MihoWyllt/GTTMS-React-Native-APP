import React, { useEffect, useMemo, useRef, useState } from 'react';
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

function getStopCode(index) {
  if (index < 26) return String.fromCharCode(65 + index);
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

function formatDate(date, language = 'English') {
  if (!date) {
    return language === 'Tagalog'
      ? 'Walang petsa ng koleksyon'
      : 'No collection date';
  }

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString(
    language === 'Tagalog' ? 'fil-PH' : 'en-PH',
    {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }
  );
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

// Supports:
// 1. Coordinate objects
// 2. GeoJSON coordinates
// 3. WKT: POINT(longitude latitude)
// 4. PostGIS EWKB hexadecimal returned by Supabase
function parseHomeCoordinates(location) {
  if (!location) return null;

  if (typeof location === 'object') {
    if (
      Array.isArray(location.coordinates) &&
      location.coordinates.length >= 2
    ) {
      const longitude = Number(location.coordinates[0]);
      const latitude = Number(location.coordinates[1]);

      if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 &&
        Math.abs(longitude) <= 180
      ) {
        return { latitude, longitude };
      }
    }

    const latitude = Number(
      location.latitude ?? location.lat ?? location.y
    );

    const longitude = Number(
      location.longitude ??
      location.lng ??
      location.lon ??
      location.x
    );

    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180
    ) {
      return { latitude, longitude };
    }

    return null;
  }

  const value = String(location).trim();

  // WKT: POINT(longitude latitude)
  const wktMatch = value.match(
    /POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)/i
  );

  if (wktMatch) {
    const longitude = Number(wktMatch[1]);
    const latitude = Number(wktMatch[2]);

    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180
    ) {
      return { latitude, longitude };
    }
  }

  // PostGIS EWKB hexadecimal
  if (
    /^[0-9A-Fa-f]+$/.test(value) &&
    value.length === 50
  ) {
    try {
      const bytes = new Uint8Array(
        value.match(/.{2}/g).map(byte => parseInt(byte, 16))
      );

      const view = new DataView(bytes.buffer);

      const byteOrder = bytes[0];

      if (byteOrder !== 0 && byteOrder !== 1) {
        throw new Error('Unsupported PostGIS byte order.');
      }

      const littleEndian = byteOrder === 1;

      const geometryType = view.getUint32(1, littleEndian);
      const hasSrid = (geometryType & 0x20000000) !== 0;

      if (!hasSrid) {
        throw new Error('PostGIS geometry does not contain an SRID.');
      }

      const srid = view.getUint32(5, littleEndian);

      if (srid !== 4326) {
        throw new Error(`Unexpected coordinate SRID: ${srid}`);
      }

      const longitude = view.getFloat64(9, littleEndian);
      const latitude = view.getFloat64(17, littleEndian);

      if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        Math.abs(latitude) <= 90 &&
        Math.abs(longitude) <= 180
      ) {
        console.log('ETA: PostGIS coordinates successfully decoded:', {
          latitude,
          longitude,
          srid,
        });

        return { latitude, longitude };
      }
    } catch (error) {
      console.log('ETA: PostGIS coordinate parsing failed:', error);
    }
  }

  console.log('ETA: Unsupported or invalid home location format:', value);

  return null;
}

function formatEta(seconds, language = 'English') {
  if (!Number.isFinite(seconds) || seconds < 0) return '--';

  const totalMinutes = Math.max(1, Math.round(seconds / 60));

  if (totalMinutes < 60) {
    return language === 'Tagalog'
      ? `~${totalMinutes} minuto`
      : `~${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (language === 'Tagalog') {
    return minutes > 0
      ? `~${hours} oras ${minutes} minuto`
      : `~${hours} oras`;
  }

  return minutes > 0
    ? `~${hours} hr ${minutes} min`
    : `~${hours} hr`;
}

function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '--';

  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }

  return `${(meters / 1000).toFixed(1)} km`;
}

const MAX_RESIDENT_ACCURACY = 35;
const MIN_RESIDENT_MOVEMENT = 4;
const MAX_RESIDENT_SPEED = 12;
const MIN_JUMP_DISTANCE = 60;

const ETA_REFRESH_INTERVAL = 30000;
const EMPTY_PICKUP_SPOTS = [];

// Supabase/PostgREST returns PostGIS geography as GeoJSON in most setups.
// Also accept WKT so the map remains compatible with an RPC/view returning text.
function normalizeSavedRoutePath(path) {
  if (!path) return [];

  let geometry = path;

  if (typeof geometry === 'string') {
    const trimmed = geometry.trim();

    try {
      geometry = JSON.parse(trimmed);
    } catch {
      const wktMatch = trimmed.match(/LINESTRING\s*(?:Z\s*)?\((.+)\)/i);
      if (!wktMatch) return [];

      return wktMatch[1]
        .split(',')
        .map(pair => pair.trim().split(/\s+/).map(Number))
        .filter(pair =>
          pair.length >= 2 &&
          Number.isFinite(pair[0]) &&
          Number.isFinite(pair[1]) &&
          Math.abs(pair[1]) <= 90 &&
          Math.abs(pair[0]) <= 180
        )
        .map(([longitude, latitude]) => [latitude, longitude]);
    }
  }

  if (geometry?.type === 'Feature') {
    geometry = geometry.geometry;
  }

  if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates)) {
    return [];
  }

  return geometry.coordinates
    .filter(pair =>
      Array.isArray(pair) &&
      Number.isFinite(Number(pair[0])) &&
      Number.isFinite(Number(pair[1])) &&
      Math.abs(Number(pair[1])) <= 90 &&
      Math.abs(Number(pair[0])) <= 180
    )
    .map(([longitude, latitude]) => [Number(latitude), Number(longitude)]);
}

function buildMapHtml(
  pickupSpots = [],
  language = 'English',
  savedRouteCoordinates = [],
  savedRouteColor = '#16A34A'
) {
  const isTagalog = language === 'Tagalog';

  const pickupAddresses = {
    'West Bank A': '3049 GSIS Rd, Pasig, 1609 Metro Manila',
    'West Bank B': '44 W Bank Rd, Pasig, 1609 Metro Manila',
    'West Bank C': '65 W Bank Rd, Pasig, 1609 Metro Manila',
    'West Bank D': 'H3MV+XC5 Pasig, Metro Manila',
    'West Bank E': 'H3MV+CHQ Pasig, Metro Manila',
    'West Bank F': 'H3JV+VRC Pasig, Metro Manila',
    'West Bank G': 'H3JW+935 Pasig, Metro Manila',
    'West Bank H': 'H3HW+Q9X Pasig, Metro Manila',
    'West Bank I': 'H3HW+6R7 Pasig, Metro Manila',
    'West Bank J': 'H3GX+H7H Pasig, Metro Manila',
    'West Bank K': 'H4F2+56Q Pasig, Metro Manila',
  };

  // Sort pickup spots by their actual database collection order.
  // Generate the A, B, C labels AFTER sorting.
  const mapStops = pickupSpots
    .map(spot => ({
      name: spot.spot_name,
      address:
        pickupAddresses[String(spot.spot_name || '').trim()] ||
        spot.spot_name,
      latitude: Number(spot.latitude),
      longitude: Number(spot.longitude),
      order: Number(spot.spot_order) || 0,
    }))
    .sort((a, b) => a.order - b.order)
    .map((spot, index) => ({
      ...spot,
      code: getStopCode(index),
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

.resident-marker-icon,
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
const savedRouteCoordinates = ${JSON.stringify(savedRouteCoordinates)};
const savedRouteColor = ${JSON.stringify(savedRouteColor)};
const isTagalog = ${JSON.stringify(isTagalog)};

const mapText = {
  myLocation: isTagalog ? 'Kasalukuyan mong lokasyon' : 'Your current location',
  liveGps: isTagalog ? 'Live na lokasyon ng GPS' : 'Live GPS location',
  pickupPoint: isTagalog ? 'Lugar ng Koleksyon ' : 'Pickup Point ',
  garbageTruck: isTagalog ? 'Trak ng Basura' : 'Garbage Truck'
};

let map = null;
let residentMarker = null;
let residentAccuracyCircle = null;
let residentAnimationFrame = null;
let truckMarker = null;

let routeLayerGroup = null;
let routeLineCasing = null;
let routeLine = null;
let routeBounds = null;
let routeVisible = false;

let truckPosition = null;
let residentPosition = null;
let hasFittedRoute = false;
let truckConnectorLine = null;
let lastConnectorRequestAt = 0;
let lastConnectorRequestPosition = null;
let connectorRequestInFlight = false;
let pickupMarkerPane = null;

function distanceBetweenCoordinates(a, b) {
  if (!a || !b) return Infinity;
  const toRadians = value => value * Math.PI / 180;
  const lat1 = toRadians(a[0]);
  const lat2 = toRadians(b[0]);
  const deltaLat = toRadians(b[0] - a[0]);
  const deltaLon = toRadians(b[1] - a[1]);
  const h = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

// Live road connection from the truck's current GPS to the first point
// of the saved collection route. Requests are throttled to avoid excessive
// calls to the public OSRM demo service while GPS updates every five seconds.
async function updateTruckToRouteConnector() {
  if (!map || !truckPosition || !savedRouteCoordinates.length || connectorRequestInFlight) return;

  const now = Date.now();
  const currentPosition = [truckPosition.latitude, truckPosition.longitude];
  const movedMeters = distanceBetweenCoordinates(lastConnectorRequestPosition, currentPosition);

  if (lastConnectorRequestAt && now - lastConnectorRequestAt < 15000) return;
  if (lastConnectorRequestPosition && movedMeters < 25) return;

  const firstRoutePoint = savedRouteCoordinates[0];
  if (!Array.isArray(firstRoutePoint) || firstRoutePoint.length < 2) return;

  lastConnectorRequestAt = now;
  lastConnectorRequestPosition = currentPosition;
  connectorRequestInFlight = true;

  const start = currentPosition[1] + ',' + currentPosition[0];
  const end = firstRoutePoint[1] + ',' + firstRoutePoint[0];
  const url = 'https://router.project-osrm.org/route/v1/driving/' + start + ';' + end + '?overview=full&geometries=geojson&steps=false';

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('OSRM HTTP ' + response.status);
    const result = await response.json();
    const coordinates = result?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) throw new Error('No road geometry returned');

    const latestPosition = [truckPosition.latitude, truckPosition.longitude];
    if (distanceBetweenCoordinates(currentPosition, latestPosition) > 250) {
      sendMessage('TRUCK CONNECTOR UPDATE SKIPPED - GPS MOVED');
      return;
    }

    const leafletCoordinates = coordinates
      .filter(point => Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
      .map(([longitude, latitude]) => [Number(latitude), Number(longitude)]);
    if (leafletCoordinates.length < 2) throw new Error('Invalid road coordinates');

    if (!truckConnectorLine) {
      truckConnectorLine = L.polyline(leafletCoordinates, {
        pane: 'overlayPane',
        color: '#15803D',
        weight: 7,
        opacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false
      }).addTo(routeLayerGroup);
    } else {
      truckConnectorLine.setLatLngs(leafletCoordinates);
    }

    sendMessage('LIVE OSRM TRUCK CONNECTOR UPDATED - ' + leafletCoordinates.length + ' ROAD POINTS');
  } catch (error) {
    sendMessage('LIVE OSRM TRUCK CONNECTOR ERROR: ' + error.message);
  } finally {
    connectorRequestInFlight = false;
  }
}

// Get the bounds using the truck's current location
// followed by all pickup spots in collection order.
function getRouteBounds() {
  const coordinates = [];

  if (truckPosition) {
    coordinates.push([
      truckPosition.latitude,
      truckPosition.longitude
    ]);
  }

  savedRouteCoordinates.forEach(point => {
    coordinates.push(point);
  });

  stops.forEach(stop => {
    if (
      Number.isFinite(stop.latitude) &&
      Number.isFinite(stop.longitude) &&
      Math.abs(stop.latitude) <= 90 &&
      Math.abs(stop.longitude) <= 180
    ) {
      coordinates.push([
        stop.latitude,
        stop.longitude
      ]);
    }
  });

  if (coordinates.length === 0) return null;

  return L.latLngBounds(coordinates);
}


// Restrict map panning to the useful area: all pickup spots and saved route
// geometry, plus the latest live GPS location. This works for both roles.
// The bounds expand when a resident or driver is far from the collection area.
function updateMapMovementBounds() {
  if (!map) return;

  const coordinates = [];
  stops.forEach(stop => {
    if (Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude)) {
      coordinates.push([stop.latitude, stop.longitude]);
    }
  });

  savedRouteCoordinates.forEach(point => {
    if (Array.isArray(point) && point.length >= 2) {
      coordinates.push([Number(point[0]), Number(point[1])]);
    }
  });

  if (truckPosition) coordinates.push([truckPosition.latitude, truckPosition.longitude]);
  if (residentPosition) coordinates.push([residentPosition.latitude, residentPosition.longitude]);

  const validCoordinates = coordinates.filter(point =>
    Number.isFinite(point[0]) && Number.isFinite(point[1]) &&
    Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180
  );
  if (!validCoordinates.length) return;

  const bounds = L.latLngBounds(validCoordinates);
  if (!bounds.isValid()) return;

  // Keep the movable area tight around the pickup route and latest live GPS.
  // The zoom floor below prevents zooming out to a country-wide view.
  map.setMaxBounds(bounds.pad(0.08));
  sendMessage('MAP MOVEMENT LIMITS UPDATED - TIGHT PICKUP AREA AND LIVE GPS');
}

// Keep the official OSRM road geometry from Supabase unchanged.
// Live truck GPS affects the marker and map bounds, never the saved route.
function updateRouteLine() {
  if (!routeLine) return;

  routeBounds = getRouteBounds();

  if (
    routeVisible &&
    !hasFittedRoute &&
    routeBounds &&
    routeBounds.isValid()
  ) {
    map.fitBounds(routeBounds, {
      padding: [45, 45],
      maxZoom: 17,
      animate: true
    });

    hasFittedRoute = true;
    sendMessage('SAVED OSRM ROUTE FITTED WITH LIVE TRUCK POSITION');
  }
}

function fitRouteBounds() {
  if (!map) return;

  routeBounds = getRouteBounds();

  if (routeBounds && routeBounds.isValid()) {
    map.fitBounds(routeBounds, {
      padding: [45, 45],
      maxZoom: 17,
      animate: true
    });

    if (truckPosition) {
      hasFittedRoute = true;
    }
  }
}

function sendMessage(message) {
  try {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(String(message));
    }
  } catch (error) {
    console.log(error);
  }
}

window.toggleResidentRoute = function(show) {
  try {
    if (!map || !routeLayerGroup) {
      sendMessage('ROUTE NOT READY');
      return;
    }

    routeVisible = Boolean(show);

    if (routeVisible) {
      if (!map.hasLayer(routeLayerGroup)) {
        routeLayerGroup.addTo(map);
      }

      hasFittedRoute = false;
      fitRouteBounds();

      // If the truck has not sent GPS yet, the map initially
      // displays the pickup spots. It will fit again when GPS arrives.
      sendMessage('RESIDENT ROUTE SHOWN');
    } else {
      if (map.hasLayer(routeLayerGroup)) {
        map.removeLayer(routeLayerGroup);
      }

      sendMessage('RESIDENT ROUTE HIDDEN');
    }
  } catch (error) {
    sendMessage('ROUTE TOGGLE ERROR: ' + error.message);
  }
};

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
    ) return;

    const target = L.latLng(latitude, longitude);
    residentPosition = { latitude, longitude };
    updateMapMovementBounds();

    if (!residentMarker) {
      residentMarker = L.circleMarker(target, {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#2583E8',
        fillOpacity: 1
      }).addTo(map);

      residentMarker.bindPopup(mapText.myLocation);
    } else {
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
        const easedProgress = 1 - Math.pow(1 - progress, 3);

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

    if (Number.isFinite(accuracy) && accuracy > 0) {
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

    if (shouldCenter) {
      map.setView(target, 18, { animate: true });
    }
  } catch (error) {
    sendMessage('RESIDENT MARKER ERROR: ' + error.message);
  }
};

// DRIVER AND RESIDENT TRUCK MARKER
// Live GPS updates the truck marker and map bounds.
// The official OSRM route remains the saved Supabase geometry.

window.updateTruckLocation = function(
  latitude,
  longitude,
  bearing,
  truckLabel,
  shouldCenter,
  shouldUpdateConnector = false
) {
  try {
    if (!map) return;

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) return;

    const position = [latitude, longitude];
    const safeBearing = Number.isFinite(bearing) ? bearing : 0;
    const safeLabel = String(
      truckLabel || mapText.garbageTruck
    );

    // Save the latest truck GPS position for the route line.
    truckPosition = {
      latitude,
      longitude
    };
    updateMapMovementBounds();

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

    const popup = document.createElement('div');
    const heading = document.createElement('b');
    heading.textContent = safeLabel;

    const status = document.createElement('div');
    status.textContent = mapText.liveGps;

    popup.appendChild(heading);
    popup.appendChild(status);

    if (!truckMarker) {
      truckMarker = L.marker(position, {
        icon,
        zIndexOffset: 1000,
        riseOnHover: true
      }).addTo(map);

      truckMarker.bindPopup(popup);
      sendMessage('LIVE TRUCK MARKER CREATED');
    } else {
      truckMarker.setLatLng(position);
      truckMarker.setIcon(icon);
      truckMarker.setPopupContent(popup);
    }

    // Keep the saved collection route fixed and draw a separate live
    // OSRM road connection from the truck to its first point.
    updateRouteLine();
    if (shouldUpdateConnector) {
      updateTruckToRouteConnector();
    }

    // When the driver's first GPS arrives, show the complete route
    // instead of zooming in so closely that the pickup spots disappear.
    if (shouldCenter && routeVisible) {
      fitRouteBounds();
      sendMessage('DRIVER ROUTE CENTERED ON TRUCK AND PICKUP SPOTS');
    } else if (shouldCenter) {
      map.setView(position, 17, { animate: true });
      sendMessage('DRIVER MAP CENTERED ON TRUCK GPS');
    }
  } catch (error) {
    sendMessage('TRUCK MARKER ERROR: ' + error.message);
  }
};

window.clearTruckLocation = function() {
  try {
    if (map && truckMarker) {
      map.removeLayer(truckMarker);
      truckMarker = null;
    }

    truckPosition = null;
    hasFittedRoute = false;
    updateMapMovementBounds();
    lastConnectorRequestAt = 0;
    lastConnectorRequestPosition = null;
    if (truckConnectorLine && routeLayerGroup) {
      routeLayerGroup.removeLayer(truckConnectorLine);
      truckConnectorLine = null;
    }

    // Keep the saved OSRM route visible even when the live truck marker clears.
    if (routeLineCasing) {
      routeLineCasing.setLatLngs(savedRouteCoordinates);
      }

    if (routeLine) {
      routeLine.setLatLngs(savedRouteCoordinates);
      }

    routeBounds = getRouteBounds();

    sendMessage('TRUCK LOCATION AND ROUTE START CLEARED');
  } catch (error) {
    sendMessage('TRUCK MARKER CLEAR ERROR: ' + error.message);
  }
};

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
      attributionControl: false,
      minZoom: 12,
      maxZoom: 19,
      maxBoundsViscosity: 1,
      worldCopyJump: false
    });

    // Do not let users zoom out to a Philippines-wide or world-wide view.
    map.setMinZoom(12);
    map.setMaxZoom(19);
    sendMessage('MAP ZOOM RESTRICTED - MIN ZOOM 12, MAX ZOOM 19');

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

    routeLayerGroup = L.layerGroup();
    routeBounds = null;
    routeVisible = false;
    truckPosition = null;
    residentPosition = null;
    hasFittedRoute = false;
    truckConnectorLine = null;
    lastConnectorRequestAt = 0;
    lastConnectorRequestPosition = null;
    connectorRequestInFlight = false;

    // Put pickup circles in a dedicated pane above every route line.
    pickupMarkerPane = map.createPane('pickupMarkerPane');
    pickupMarkerPane.style.zIndex = 650;
    pickupMarkerPane.style.pointerEvents = 'auto';

    // Draw the approved OSRM road geometry saved in Supabase.
    // Use a white casing plus a strong green center stroke so the route
    // remains visible over busy OSM tiles and around orange pickup markers.
    // Both layers stay inside routeLayerGroup so resident route visibility
    // continues to work exactly as before.
    routeLineCasing = L.polyline(savedRouteCoordinates, {
      pane: 'overlayPane',
      color: '#FFFFFF',
      weight: 12,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false
    }).addTo(routeLayerGroup);

    routeLine = L.polyline(savedRouteCoordinates, {
      pane: 'overlayPane',
      color: savedRouteColor || '#16A34A',
      weight: 7,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false
    }).addTo(routeLayerGroup);

    if (validStops.length === 0) {
      map.setView([14.5739, 121.1112], 15);
      sendMessage('MAP LOADED - NO PICKUP SPOTS');
    } else {
      // Add pickup markers in database collection order.
      validStops.forEach(stop => {
        const marker = L.circleMarker(
          [stop.latitude, stop.longitude],
          {
            pane: 'pickupMarkerPane',
            radius: 9,
            color: '#FFFFFF',
            weight: 3,
            fillColor: '#F28C28',
            fillOpacity: 1
          }
        ).addTo(routeLayerGroup);

        const popup = document.createElement('div');
        const heading = document.createElement('b');

        heading.textContent = mapText.pickupPoint + stop.code;

        const name = document.createElement('div');
        name.textContent = stop.address || stop.name;

        popup.appendChild(heading);
        popup.appendChild(name);

        marker.bindPopup(popup);
      });

      // Pickup markers remain above the route lines via pickupMarkerPane.

      // Initially frame the pickup spots.
      // Once truck GPS arrives, the route bounds will include the truck.
      const coordinates = validStops.map(stop => [
        stop.latitude,
        stop.longitude
      ]);

      routeBounds = L.latLngBounds(coordinates);

      map.setView(routeBounds.getCenter(), 14);

      sendMessage('PICKUP SPOTS SORTED BY COLLECTION ORDER');
    }

    routeBounds = getRouteBounds();
    if (routeBounds && routeBounds.isValid()) {
      map.fitBounds(routeBounds, {
        padding: [45, 45],
        maxZoom: 17,
        animate: false
      });
    }
    updateMapMovementBounds();

    if (savedRouteCoordinates.length > 0) {
      sendMessage(
        'SAVED OSRM ROUTE LOADED - ' +
        savedRouteCoordinates.length +
        ' ROAD POINTS'
      );
    } else {
      sendMessage('NO SAVED OSRM ROUTE GEOMETRY FOUND');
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
    sendMessage('MAP INITIALIZATION FAILED: ' + error.message);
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

export function MapScreen({
  state,
  language = 'English',
  onOpenMyLocation,
  onToggleSheet,
  onStartRoute,
  onToggleCollectionPause,
}) {
  const isTagalog = language === 'Tagalog';

  const tr = (english, tagalog) =>
    isTagalog ? tagalog : english;

  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [issueNote, setIssueNote] = useState(
    tr(
      'Confirm only after pickup is complete',
      'Kumpirmahin lamang kapag tapos na ang koleksyon'
    )
  );

  const [routeData, setRouteData] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(true);
  const [routeError, setRouteError] = useState('');

  const [showResidentRoute, setShowResidentRoute] = useState(true);

  const webViewRef = useRef(null);
  const locationWatcherRef = useRef(null);

  // DRIVER GPS REFERENCES
  const driverLocationWatcherRef = useRef(null);
  const hasCenteredDriver = useRef(false);

  const hasCenteredResident = useRef(false);
  const lastRecenterToken = useRef(0);
  const lastGeocodedLocation = useRef(null);
  const lastAcceptedResidentLocation = useRef(null);

  const [residentLocation, setResidentLocation] = useState(null);
  const [driverLocation, setDriverLocation] = useState(null);

  const [residentLocationStatus, setResidentLocationStatus] =
    useState(tr('Getting your location...', 'Kinukuha ang iyong lokasyon...'));

  const [residentAddress, setResidentAddress] = useState(
    tr('Finding nearby street...', 'Hinahanap ang kalapit na kalsada...')
  );

  const [mapReady, setMapReady] = useState(false);
  const [recenterToken, setRecenterToken] = useState(0);

  const [liveTruck, setLiveTruck] = useState(null);

  const isDriver = state.userRole === USER_ROLES.DRIVER;
  const isResident = state.userRole === USER_ROLES.RESIDENT;

  // Resident tracking is automatic: live GPS status updates as soon as the
  // assigned driver starts broadcasting. No manual tracking toggle.
  const isTruckTrackingEnabled = isResident && Boolean(liveTruck);
  // Keep the last successful truck location during temporary empty API polls.
  const liveTruckRef = useRef(null);

  const [truckLocationStatus, setTruckLocationStatus] =
    useState(tr('Waiting for truck GPS...', 'Naghihintay ng GPS ng trak...'));

  // ETA STATE
  const [homeDestination, setHomeDestination] = useState(null);
  const [etaInfo, setEtaInfo] = useState(null);
  const [etaStatus, setEtaStatus] = useState(
    tr('Loading saved home address...', 'Nilo-load ang naka-save na address...')
  );

  // LOAD ROUTE DATA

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

          console.log('GTTMS MAP DATABASE DATA:', result.data);
          console.log('GTTMS MAP PICKUP SPOTS:', result.data.pickupSpots);
          console.log(
            'GTTMS SAVED OSRM ROUTE:',
            result.data.route?.path_geojson
          );
        }
      } catch (error) {
        console.log('GTTMS MAP DATABASE ERROR:', error);

        if (isMounted) setRouteError(error.message);
      } finally {
        if (isMounted) setLoadingRoute(false);
      }
    }

    loadRoute();

    return () => {
      isMounted = false;
    };
  }, []);

  // LOAD RESIDENT SAVED HOME LOCATION FOR ETA

  useEffect(() => {
    let cancelled = false;

    async function loadSavedHomeLocation() {
      if (!isResident) {
        setHomeDestination(null);
        setEtaInfo(null);
        setEtaStatus(
          tr('Resident-only ETA.', 'Para lamang sa residente ang ETA.')
        );
        return;
      }

      setEtaStatus(
        tr('Loading saved home address...', 'Nilo-load ang naka-save na address...')
      );

      try {
        const profile = await gttmsApi.getResidentLocation();

        if (cancelled) return;

        const savedCoordinates = profile?.house_location;

        console.log('ETA RESIDENT PROFILE:', profile);
        console.log('ETA HOUSE LOCATION:', savedCoordinates);

        const coordinates = parseHomeCoordinates(savedCoordinates);

        if (!coordinates) {
          console.log(
            'ETA: Saved house_location is missing or invalid.',
            savedCoordinates
          );

          setHomeDestination(null);
          setEtaStatus(
            tr(
              'Save your home location in Settings to see ETA.',
              'I-save ang lokasyon ng iyong bahay sa Settings para makita ang ETA.'
            )
          );
          return;
        }

        const destination = {
          ...coordinates,
          address: profile?.house_address || '',
        };

        setHomeDestination(destination);

        setEtaStatus(
          tr('Home destination loaded.', 'Na-load ang lokasyon ng bahay.')
        );

        console.log('ETA HOME DESTINATION:', destination);
      } catch (error) {
        console.log('ETA HOME LOCATION ERROR:', error);

        if (!cancelled) {
          setHomeDestination(null);
          setEtaStatus(
            tr(
              'Unable to load saved home address.',
              'Hindi ma-load ang naka-save na address ng bahay.'
            )
          );
        }
      }
    }

    loadSavedHomeLocation();

    return () => {
      cancelled = true;
    };
  }, [isResident, isTagalog]);

  // RESIDENT GPS

  useEffect(() => {
    let cancelled = false;

    lastAcceptedResidentLocation.current = null;

    function acceptResidentLocation(location) {
      if (cancelled || !location?.coords) return;

      const { latitude, longitude, accuracy } = location.coords;

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        console.log('RESIDENT GPS: Invalid coordinates ignored.');
        return;
      }

      if (
        !Number.isFinite(accuracy) ||
        accuracy <= 0 ||
        accuracy > MAX_RESIDENT_ACCURACY
      ) {
        console.log('RESIDENT GPS: Poor accuracy ignored:', accuracy);

        setResidentLocationStatus(
          tr(
            'GPS signal is weak. Finding a more accurate location...',
            'Mahina ang GPS signal. Naghahanap ng mas tumpak na lokasyon...'
          )
        );

        return;
      }

      const currentCoordinates = { latitude, longitude };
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

        const maximumAllowedDistance = Math.max(
          MIN_JUMP_DISTANCE,
          elapsedSeconds * MAX_RESIDENT_SPEED
        );

        if (distance > maximumAllowedDistance) {
          console.log('RESIDENT GPS: Sudden location jump ignored.', {
            distance: Math.round(distance),
            allowed: Math.round(maximumAllowedDistance),
            accuracy,
          });

          setResidentLocationStatus(
            tr(
              'Filtering an inaccurate GPS reading...',
              'Sinusuri ang hindi tumpak na GPS reading...'
            )
          );

          return;
        }

        if (distance < MIN_RESIDENT_MOVEMENT) {
          setResidentLocationStatus(
            tr('Your location is active.', 'Aktibo ang iyong lokasyon.')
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
        tr('Your location is active.', 'Aktibo ang iyong lokasyon.')
      );

      console.log('RESIDENT GPS: Accepted location:', {
        latitude,
        longitude,
        accuracy,
      });
    }

    async function startResidentLocation() {
      if (!isResident) {
        setResidentLocation(null);
        setResidentLocationStatus(
          tr('Location is resident-only.', 'Para lamang ito sa residente.')
        );
        return;
      }

      try {
        setResidentLocationStatus(
          tr(
            'Requesting location permission...',
            'Humihingi ng pahintulot sa lokasyon...'
          )
        );

        const permission =
          await Location.requestForegroundPermissionsAsync();

        if (cancelled) return;

        if (permission.status !== 'granted') {
          setResidentLocationStatus(
            tr('Location permission denied.', 'Hindi pinayagan ang lokasyon.')
          );
          return;
        }

        setResidentLocationStatus(
          tr(
            'Finding an accurate GPS location...',
            'Hinahanap ang tumpak na lokasyon ng GPS...'
          )
        );

        try {
          const initialLocation =
            await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
            });

          if (!cancelled) acceptResidentLocation(initialLocation);
        } catch (error) {
          console.log('RESIDENT INITIAL GPS ERROR:', error);
        }

        if (cancelled) return;

        const watcher = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 3,
          },
          location => acceptResidentLocation(location)
        );

        if (cancelled) {
          watcher.remove();
        } else {
          locationWatcherRef.current = watcher;
        }
      } catch (error) {
        console.log('RESIDENT LOCATION ERROR:', error);

        if (!cancelled) {
          setResidentLocationStatus(
            tr('Unable to get your location.', 'Hindi makuha ang iyong lokasyon.')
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
  }, [isResident, isTagalog]);

  // DRIVER GPS
  // Uses the driver's phone GPS for the truck marker while the route is active.
  // This is for map display only. It does not create or upload telemetry.

  useEffect(() => {
    let cancelled = false;

    async function startDriverLocation() {
      if (!isDriver || !state.isRouteStarted) {
        setDriverLocation(null);
        hasCenteredDriver.current = false;
        return;
      }

      try {
        console.log('DRIVER GPS: Requesting foreground location permission.');

        const permission =
          await Location.requestForegroundPermissionsAsync();

        if (cancelled) return;

        if (permission.status !== 'granted') {
          console.log('DRIVER GPS: Location permission denied.');
          return;
        }

        try {
          const initialLocation =
            await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
            });

          if (!cancelled && initialLocation?.coords) {
            const { latitude, longitude } = initialLocation.coords;

            if (
              Number.isFinite(latitude) &&
              Number.isFinite(longitude) &&
              Math.abs(latitude) <= 90 &&
              Math.abs(longitude) <= 180
            ) {
              setDriverLocation(initialLocation);

              console.log('DRIVER GPS: Initial location:', {
                latitude,
                longitude,
                accuracy: initialLocation.coords.accuracy,
              });
            }
          }
        } catch (error) {
          console.log('DRIVER INITIAL GPS ERROR:', error);
        }

        if (cancelled) return;

        const watcher = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 3,
          },
          location => {
            if (cancelled || !location?.coords) return;

            const { latitude, longitude } = location.coords;

            if (
              !Number.isFinite(latitude) ||
              !Number.isFinite(longitude) ||
              Math.abs(latitude) > 90 ||
              Math.abs(longitude) > 180
            ) {
              console.log('DRIVER GPS: Invalid coordinates ignored.');
              return;
            }

            setDriverLocation(location);

            console.log('DRIVER GPS: Updated location:', {
              latitude,
              longitude,
              accuracy: location.coords.accuracy,
            });
          }
        );

        if (cancelled) {
          watcher.remove();
        } else {
          driverLocationWatcherRef.current = watcher;
        }
      } catch (error) {
        console.log('DRIVER GPS ERROR:', error);
      }
    }

    startDriverLocation();

    return () => {
      cancelled = true;

      if (driverLocationWatcherRef.current) {
        driverLocationWatcherRef.current.remove();
        driverLocationWatcherRef.current = null;
      }
    };
  }, [isDriver, state.isRouteStarted]);

  // RESIDENT ADDRESS

  useEffect(() => {
    if (!isResident || !residentLocation) return;

    const latitude = residentLocation.coords.latitude;
    const longitude = residentLocation.coords.longitude;

    const currentCoordinates = { latitude, longitude };

    if (lastGeocodedLocation.current) {
      const distance = getDistanceInMeters(
        lastGeocodedLocation.current,
        currentCoordinates
      );

      if (distance < 100) return;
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
        const district = address.district || address.subregion || '';
        const city = address.city || address.region || '';

        const parts = [...new Set(
          [street, district, city]
            .map(value => value?.trim())
            .filter(Boolean)
        )];

        if (!cancelled) {
          setResidentAddress(
            parts.length > 0
              ? parts.join(', ')
              : tr('Nearby location', 'Kalapit na lokasyon')
          );
        }
      } catch (error) {
        console.log('RESIDENT REVERSE GEOCODING ERROR:', error);

        if (!cancelled) {
          setResidentAddress(tr('My Location', 'Aking Lokasyon'));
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
    isTagalog,
  ]);

  // SEND RESIDENT GPS TO MAP

  useEffect(() => {
    if (!isResident || !mapReady || !residentLocation) return;

    const latitude = residentLocation.coords.latitude;
    const longitude = residentLocation.coords.longitude;
    const accuracy = residentLocation.coords.accuracy || 20;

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
  }, [isResident, mapReady, residentLocation, recenterToken]);

  // DATABASE DATA

  const pickupSpots = routeData?.pickupSpots || EMPTY_PICKUP_SPOTS;
  const route = routeData?.route;
  const assignedTruck = routeData?.assignedTruck;
  const truck = assignedTruck?.truck;
  const schedules = routeData?.schedules || [];

  const routeName = route?.route_name || 'Route A';
  // Prefer the GeoJSON returned by get_route_path_geojson RPC.
  // Keep the original route.path as a compatibility fallback.
  const savedRouteGeometry = route?.path_geojson || route?.path || null;

  const savedRouteCoordinates = useMemo(
    () => normalizeSavedRoutePath(savedRouteGeometry),
    [savedRouteGeometry]
  );
  const savedRouteColor = route?.route_color || '#16A34A';

  const truckName = truck
    ? `Truck ${truck.truck_id}`
    : tr('No Assigned Truck', 'Walang Nakatalagang Trak');

  const truckPlate = truck?.plate_number ||
    tr('Not assigned', 'Hindi nakatalaga');

  // SEND DRIVER'S OWN GPS TO THE TRUCK MARKER

  useEffect(() => {
    if (
      !mapReady ||
      !isDriver ||
      !state.isRouteStarted ||
      !driverLocation?.coords
    ) {
      if (mapReady && isDriver && !state.isRouteStarted) {
        webViewRef.current?.injectJavaScript(`
          if (window.clearTruckLocation) {
            window.clearTruckLocation();
          }
          true;
        `);
      }

      return;
    }

    const { latitude, longitude, heading } = driverLocation.coords;

    const bearing =
      Number.isFinite(heading) && heading >= 0
        ? heading
        : 0;

    const shouldCenter = !hasCenteredDriver.current;

    if (shouldCenter) {
      hasCenteredDriver.current = true;
    }

    const truckLabel = [
      truckPlate || truckName,
      tr('Your live GPS location', 'Live na GPS lokasyon mo'),
    ].join(' • ');

    const javascript = `
      if (window.updateTruckLocation) {
        window.updateTruckLocation(
          ${latitude},
          ${longitude},
          ${bearing},
          ${JSON.stringify(truckLabel)},
          ${shouldCenter},
          true
        );
      }
      true;
    `;

    webViewRef.current?.injectJavaScript(javascript);
  }, [
    mapReady,
    isDriver,
    state.isRouteStarted,
    driverLocation,
    truckPlate,
    truckName,
    isTagalog,
  ]);

  // LIVE TRUCK LOCATION FOR RESIDENTS

  useEffect(() => {
    let cancelled = false;
    let interval = null;

    if (!isResident) {
      liveTruckRef.current = null;
      setLiveTruck(null);
      setTruckLocationStatus(
        tr(
          'Resident-only live tracking.',
          'Para lamang sa residente ang live tracking.'
        )
      );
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
            item => Number(item.truck_id) === Number(truckId)
          );
        }

        if (!matchingTruck && routeName) {
          matchingTruck = (trucks || []).find(
            item =>
              String(item.route_name || '').toLowerCase() ===
              String(routeName).toLowerCase()
          );
        }

        if (matchingTruck) {
          liveTruckRef.current = matchingTruck;
          setLiveTruck(matchingTruck);
          setTruckLocationStatus(
            tr('Truck location is live.', 'Live ang lokasyon ng trak.')
          );
        } else if (liveTruckRef.current) {
          // A temporary empty poll should not remove the resident's truck marker.
          // Keep the last known position until a newer location is received.
          console.log(
            'LIVE TRUCK: No matching truck in this poll; keeping last known location.'
          );
          setTruckLocationStatus(
            tr(
              'Connection interrupted. Showing last known truck location.',
              'Naputol ang koneksyon. Ipinapakita ang huling alam na lokasyon ng trak.'
            )
          );
        } else {
          setTruckLocationStatus(
            tr(
              'Waiting for the driver to share GPS.',
              'Naghihintay na ibahagi ng drayber ang GPS.'
            )
          );
        }
      } catch (error) {
        console.log('LIVE TRUCK FETCH ERROR:', error);

        if (!cancelled) {
          setTruckLocationStatus(
            tr(
              'Unable to retrieve truck GPS.',
              'Hindi makuha ang GPS ng trak.'
            )
          );
        }
      }
    }

    loadLiveTruck();
    interval = setInterval(loadLiveTruck, 5000);

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [
    isResident,
    assignedTruck?.truck?.truck_id,
    routeName,
    isTagalog,
  ]);

  // CALCULATE ROAD ETA TO SAVED HOME ADDRESS

  useEffect(() => {
    let cancelled = false;
    let interval = null;
    let activeController = null;

    if (!isResident || !homeDestination) {
      setEtaInfo(null);
      return;
    }

    async function calculateTruckEta() {
      if (cancelled) return;

      if (!liveTruck) {
        setEtaInfo(null);
        setEtaStatus(
          tr(
            'Waiting for live truck GPS...',
            'Naghihintay ng live GPS ng trak...'
          )
        );
        return;
      }

      const truckLatitude = Number(liveTruck.latitude);
      const truckLongitude = Number(liveTruck.longitude);

      if (
        !Number.isFinite(truckLatitude) ||
        !Number.isFinite(truckLongitude) ||
        Math.abs(truckLatitude) > 90 ||
        Math.abs(truckLongitude) > 180
      ) {
        setEtaInfo(null);
        setEtaStatus(
          tr(
            'Truck GPS coordinates are invalid.',
            'Hindi wasto ang GPS coordinates ng trak.'
          )
        );
        return;
      }

      if (activeController) {
        activeController.abort();
      }

      const controller = new AbortController();
      activeController = controller;

      setEtaStatus(
        tr('Calculating road ETA...', 'Kinakalkula ang oras ng biyahe...')
      );

      try {
        const origin = `${truckLongitude},${truckLatitude}`;
        const destination =
          `${homeDestination.longitude},${homeDestination.latitude}`;

        const url =
          `https://router.project-osrm.org/route/v1/driving/` +
          `${origin};${destination}?overview=false&steps=false`;

        const response = await fetch(url, {
          signal: controller.signal,
        });

        const result = await response.json();

        if (cancelled || controller.signal.aborted) return;

        if (
          !response.ok ||
          result.code !== 'Ok' ||
          !result.routes?.length
        ) {
          throw new Error(
            result.message || 'No driving route was returned.'
          );
        }

        const bestRoute = result.routes[0];

        if (
          !Number.isFinite(bestRoute.duration) ||
          !Number.isFinite(bestRoute.distance)
        ) {
          throw new Error('The routing service returned invalid values.');
        }

        setEtaInfo({
          duration: bestRoute.duration,
          distance: bestRoute.distance,
          calculatedAt: Date.now(),
        });

        setEtaStatus(
          tr(
            'Estimated road travel time to your home',
            'Tinatayang oras ng biyahe papunta sa iyong bahay'
          )
        );

        console.log('GTTMS TRUCK ETA:', {
          durationSeconds: bestRoute.duration,
          distanceMeters: bestRoute.distance,
          truckCoordinates: {
            latitude: truckLatitude,
            longitude: truckLongitude,
          },
          destination: homeDestination,
        });
      } catch (error) {
        if (
          cancelled ||
          controller.signal.aborted ||
          error.name === 'AbortError'
        ) {
          return;
        }

        console.log('TRUCK ETA ERROR:', error);

        setEtaInfo(null);
        setEtaStatus(
          tr(
            'Unable to calculate ETA right now.',
            'Hindi makalkula ang ETA sa ngayon.'
          )
        );
      }
    }

    calculateTruckEta();

    interval = setInterval(
      calculateTruckEta,
      ETA_REFRESH_INTERVAL
    );

    return () => {
      cancelled = true;

      if (interval) clearInterval(interval);

      if (activeController) {
        activeController.abort();
      }
    };
  }, [
    isResident,
    homeDestination,
    liveTruck?.latitude,
    liveTruck?.longitude,
    isTagalog,
  ]);

  // SEND RESIDENT'S LIVE TRUCK POSITION TO MAP

  useEffect(() => {
    if (!mapReady || !isResident) return;

    if (!isTruckTrackingEnabled || !liveTruck) {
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

    const bearing = liveTruck.bearing == null
      ? 0
      : Number(liveTruck.bearing);

    const truckLabel = [
      liveTruck.plate_number || `Truck ${liveTruck.truck_id || ''}`,
      tr('Live location', 'Live na lokasyon')
    ].join(' • ');

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return;
    }

    const javascript = `
      if (window.updateTruckLocation) {
        window.updateTruckLocation(
          ${latitude},
          ${longitude},
          ${Number.isFinite(bearing) ? bearing : 0},
          ${JSON.stringify(truckLabel)},
          false,
          true
        );
      }
      true;
    `;

    webViewRef.current?.injectJavaScript(javascript);
  }, [mapReady, isResident, isTruckTrackingEnabled, liveTruck, isTagalog]);

  // ROUTE VISIBILITY
  // Drivers always see the route. Residents control it using SHOW/HIDE ROUTE.

  useEffect(() => {
    if (!mapReady) return;

    const shouldShowRoute =
      isDriver || (isResident && showResidentRoute);

    const javascript = `
      if (window.toggleResidentRoute) {
        window.toggleResidentRoute(${shouldShowRoute});
      }
      true;
    `;

    webViewRef.current?.injectJavaScript(javascript);
  }, [mapReady, isDriver, isResident, showResidentRoute]);

  const handleToggleResidentRoute = () => {
    setShowResidentRoute(value => !value);
  };


  // THEME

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

  // ROUTE DISPLAY DATA

  // Keep the pickup array stable between unrelated screen renders.
  // Recreating the WebView HTML/source on every GPS or telemetry update
  // can make WebView reload and erase the Leaflet truck marker.
  const validPickupSpots = useMemo(
    () => pickupSpots.filter(
      spot =>
        Number.isFinite(Number(spot.latitude)) &&
        Number.isFinite(Number(spot.longitude))
    ),
    [pickupSpots]
  );

  const activeSchedule =
    schedules.find(schedule => schedule.status === 'scheduled') ||
    schedules[0] ||
    null;

  const scheduleDate = activeSchedule
    ? formatDate(activeSchedule.collection_date, language)
    : tr('No scheduled collection', 'Walang nakaiskedyul na koleksyon');

  const scheduleTime = activeSchedule
    ? `${formatTime(activeSchedule.start_time)} - ${formatTime(activeSchedule.end_time)}`
    : tr('No collection time', 'Walang oras ng koleksyon');

  const nearestPickupPoint = useMemo(() => {
    if (!liveTruck) return null;

    const truckLat = Number(liveTruck.latitude);
    const truckLng = Number(liveTruck.longitude);
    if (!Number.isFinite(truckLat) || !Number.isFinite(truckLng)) return null;

    let nearest = null;
    let nearestDistance = Infinity;

    validPickupSpots.forEach((spot, index) => {
      const lat = Number(spot.latitude);
      const lng = Number(spot.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const toRadians = value => value * Math.PI / 180;
      const dLat = toRadians(lat - truckLat);
      const dLng = toRadians(lng - truckLng);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(truckLat)) *
        Math.cos(toRadians(lat)) *
        Math.sin(dLng / 2) ** 2;
      const distance = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = { code: getStopCode(index), distance };
      }
    });

    return nearest;
  }, [liveTruck?.latitude, liveTruck?.longitude, validPickupSpots]);

  // DRIVER STOP PROGRESS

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

  const completedStops = Math.min(currentIndex, totalStops);

  const routePercent = totalStops > 0
    ? Math.round((completedStops / totalStops) * 100)
    : 0;

  const mapHtml = useMemo(
    () => buildMapHtml(
      validPickupSpots,
      language,
      savedRouteCoordinates,
      savedRouteColor
    ),
    [validPickupSpots, language, savedRouteCoordinates, savedRouteColor]
  );
  const mapSource = useMemo(() => ({ html: mapHtml }), [mapHtml]);

  // REPORT ISSUE

  const handleSendIssue = async () => {
    const clean =
      issueText.trim() ||
      tr(
        'West Bank Rd. traffic / road delay',
        'Trapiko o pagkaantala sa West Bank Road'
      );

    try {
      const result = await gttmsApi.submitIssueReport({
        stopCode: activeStop ? getStopCode(safeIdx) : 'Route',
        description: clean,
      });

      if (!result.connected) {
        setIssueNote(
          tr(
            'Unable to send issue report. REST API unavailable.',
            'Hindi maipadala ang ulat. Hindi available ang REST API.'
          )
        );
        return;
      }

      setIssueNote(
        tr(`Issue logged: ${clean}`, `Naitala ang problema: ${clean}`)
      );

      setIssueText('');
      setShowIssueModal(false);
    } catch (error) {
      console.log('ISSUE REPORT ERROR:', error);

      setIssueNote(
        tr(
          'Unable to send issue report. Please try again.',
          'Hindi maipadala ang ulat. Pakisubukang muli.'
        )
      );
    }
  };

  // RECENTER RESIDENT MAP

  const handleRecenterResident = () => {
    if (!residentLocation) {
      setResidentLocationStatus(
        tr(
          'Waiting for your GPS location...',
          'Naghihintay sa lokasyon ng iyong GPS...'
        )
      );
      return;
    }

    setRecenterToken(value => value + 1);
  };

  // SCREEN

  return (
    <View style={styles.root}>
      <WebView
        ref={webViewRef}
        source={mapSource}
        style={styles.map}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        mixedContentMode="compatibility"
        onLoadStart={() => setMapReady(false)}
        onLoadEnd={() => {
          console.log('GTTMS WEBVIEW FINISHED LOADING');
        }}
        onMessage={event => {
          const message = event.nativeEvent.data;
          console.log('GTTMS MAP MESSAGE:', message);

          if (message === 'MAP_READY') {
            setMapReady(true);
          }
        }}
        onError={event => {
          console.log('MAP WEBVIEW ERROR:', event.nativeEvent);
        }}
        onHttpError={event => {
          console.log('MAP HTTP ERROR:', event.nativeEvent);
        }}
      />

      {isResident && (
        <TouchableOpacity
          style={styles.myLocationButton}
          activeOpacity={0.85}
          onPress={() => onOpenMyLocation?.()}
        >
          <View style={styles.myLocationDot} />

          <Text style={styles.myLocationText} numberOfLines={1}>
            {residentLocation
              ? residentAddress
              : residentLocationStatus}
          </Text>
        </TouchableOpacity>
      )}

      {isDriver && state.isRouteStarted ? (
        <View style={styles.gpsPill}>
          <View style={styles.greenDot} />

          <Text style={styles.gpsPillText}>
            {tr('GPS Broadcast Active (5s)', 'Aktibo ang GPS Broadcast (5s)')}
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

            {loadingRoute ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator
                  size="large"
                  color={COLORS.brandBlue}
                />

                <Text style={[styles.loadingText, { color: textPrimary }]}>
                  {tr(
                    'Loading route from database...',
                    'Nilo-load ang ruta mula sa database...'
                  )}
                </Text>
              </View>
            ) : routeError ? (
              <View style={styles.loadingBox}>
                <Text style={styles.errorText}>
                  {tr('Unable to load route data.', 'Hindi ma-load ang datos ng ruta.')}
                </Text>

                <Text style={[styles.footerNote, { color: slateLabel }]}>
                  {routeError}
                </Text>
              </View>
            ) : totalStops === 0 ? (
              <View style={styles.loadingBox}>
                <Text style={styles.errorText}>
                  {tr('No pickup spots found.', 'Walang nakitang mga lugar ng koleksyon.')}
                </Text>

                <Text style={[styles.footerNote, { color: slateLabel }]}>
                  {tr(
                    'Add pickup spots to this route in Supabase.',
                    'Magdagdag ng mga lugar ng koleksyon sa rutang ito sa Supabase.'
                  )}
                </Text>
              </View>
            ) : isDriver ? (

              !state.isRouteStarted ? (
                <View>
                  <Text style={styles.blueHeading}>{routeName}</Text>

                  <Text style={[styles.driverAddress, { color: textPrimary }]}>
                    West Bank Road, San Andres, Cainta, Rizal
                  </Text>

                  <Text style={[styles.metaLabel, { color: slateLabel }]}>
                    {totalStops}{' '}
                    {tr(
                      'pickup spots loaded from database',
                      'mga lugar ng koleksyon ang na-load mula sa database'
                    )}
                  </Text>

                  <Text style={[styles.metaLabel, { color: slateLabel }]}>
                    {tr('Assigned:', 'Nakatalaga:')} {truckName} ({truckPlate})
                  </Text>

                  <View style={styles.spacer14} />

                  <GttmsPrimaryButton
                    text={tr('Start Route', 'Simulan ang Ruta')}
                    onPress={onStartRoute}
                    trailingPlay
                  />
                </View>
              ) : routeCompleted ? (
                <View>
                  <Text style={styles.blueHeading}>
                    {tr('Route Completed!', 'Tapos na ang Ruta!')}
                  </Text>

                  <Text style={[styles.stopHeadline, { color: textPrimary }]}>
                    {tr(
                      `All ${totalStops} pickup spots have been collected.`,
                      `Nakolekta na ang basura sa lahat ng ${totalStops} lugar ng koleksyon.`
                    )}
                  </Text>

                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>
                      {completedStops} / {totalStops}{' '}
                      {tr('stops collected', 'hintuan ang nakolekta')}
                    </Text>

                    <Text style={styles.progressLabel}>100%</Text>
                  </View>

                  <View style={styles.linearTrack}>
                    <View style={[styles.linearFill, { width: '100%' }]} />
                  </View>

                  <Text style={[styles.footerNote, { color: slateLabel }]}>
                    {tr(
                      'Route pickup points completed.',
                      'Tapos na ang lahat ng lugar ng koleksyon sa ruta.'
                    )}
                  </Text>
                </View>
              ) : (
                <View>
                  <Text style={[styles.metaLabel, { color: slateLabel }]}>
                    {tr('Current Pick-Up Spot - ', 'Kasalukuyang Lugar ng Koleksyon - ')}
                    <Text style={{ color: COLORS.spotOrangeVivid, fontWeight: '800' }}>
                      {getStopCode(safeIdx)}
                    </Text>
                  </Text>

                  <Text style={[styles.stopHeadline, { color: textPrimary }]}>
                    {activeStop?.spot_name}
                  </Text>

                  <View style={styles.divider} />

                  <Text style={[styles.nextStopText, { color: textPrimary }]}>
                    {nextStop
                      ? `${tr('Next:', 'Susunod:')} ${tr('Spot', 'Lugar')} ${getStopCode(safeIdx + 1)} | ${nextStop.spot_name}`
                      : tr(
                          'Next: Final pickup spot completed',
                          'Susunod: Nakumpleto na ang huling lugar ng koleksyon'
                        )}
                  </Text>

                  <View style={styles.progressHeader}>
                    <Text style={styles.progressLabel}>
                      {completedStops} / {totalStops}{' '}
                      {tr('stops collected', 'hintuan ang nakolekta')}
                    </Text>

                    <Text style={styles.progressLabel}>{routePercent}%</Text>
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
                      text={state.isCollectionPaused
                        ? tr('Resume Collection', 'Ipagpatuloy ang Koleksyon')
                        : tr('Pause the Collection', 'I-pause ang Koleksyon')}
                      onPress={onToggleCollectionPause}
                      style={styles.flex12}
                    />

                    <GttmsOutlinedActionButton
                      text={tr('Report Issue', 'Mag-ulat ng Problema')}
                      onPress={() => setShowIssueModal(true)}
                      darkMode={darkMode}
                      style={styles.flex10}
                    />
                  </View>

                  {state.isCollectionPaused ? (
                    <Text style={[styles.footerNote, { color: COLORS.warning || '#D97706' }]}>
                      {tr(
                        'Collection paused. Resume when the truck is ready to continue.',
                        'Naka-pause ang koleksyon. Ipagpatuloy kapag handa nang magpatuloy ang trak.'
                      )}
                    </Text>
                  ) : null}

                  <Text style={[styles.footerNote, { color: slateLabel }]}>
                    {issueNote}
                  </Text>
                </View>
              )

            ) : (

              <View style={styles.residentTrackerPanel}>
                <View style={styles.residentHeader}>
                  <View style={styles.residentTruckIcon}>
                    <Text style={styles.residentTruckIconText}>🚚</Text>
                  </View>

                  <View style={styles.residentTruckInfo}>
                    <Text style={[styles.residentTruckName, { color: textPrimary }]}>
                      {truckName}
                    </Text>
                    <Text style={[styles.residentPlate, { color: slateLabel }]}>
                      {truckPlate}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.routeBadge,
                      showResidentRoute && styles.routeBadgeActive,
                    ]}
                    onPress={handleToggleResidentRoute}
                    activeOpacity={0.82}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showResidentRoute
                        ? tr('Hide West Bank Road route', 'Itago ang ruta ng West Bank Road')
                        : tr('Show West Bank Road route', 'Ipakita ang ruta ng West Bank Road')
                    }
                  >
                    <Text style={styles.routeBadgeText} numberOfLines={1}>
                      {routeName}
                    </Text>
                    <Text style={styles.routeBadgeHint} numberOfLines={1}>
                      {showResidentRoute
                        ? tr('HIDE ROUTE', 'ITAGO ANG RUTA')
                        : tr('SHOW ROUTE', 'IPAKITA ANG RUTA')}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.residentCardDivider} />

                <Text style={[styles.residentSectionLabel, { color: slateLabel }]}>
                  {tr('LIVE TRUCK STATUS', 'KATAYUAN NG TRAK') }
                </Text>
                <Text
                  style={[
                    styles.residentLiveStatus,
                    { color: liveTruck ? COLORS.onlineGreen : slateLabel },
                  ]}
                >
                  {liveTruck
                    ? tr('Truck location is live.', 'Live ang lokasyon ng trak.')
                    : tr('Waiting for truck GPS...', 'Naghihintay ng GPS ng trak...')}
                </Text>

                <View style={styles.residentCardDivider} />

                <Text style={[styles.residentSectionLabel, { color: slateLabel }]}>
                  {tr('NEXT COLLECTION', 'SUSUNOD NA KOLEKSYON')}
                </Text>
                <Text style={[styles.residentScheduleDate, { color: textPrimary }]}>
                  {scheduleDate}
                </Text>
                <Text style={[styles.residentScheduleTime, { color: COLORS.brandBlue }]}>
                  {scheduleTime}
                </Text>

                <View style={styles.residentWasteRow}>
                  <Text style={[styles.residentWasteLabel, { color: slateLabel }]}>
                    {tr('WASTE TYPE', 'URI NG BASURA')}
                  </Text>
                  <Text style={[styles.residentWasteType, { color: textPrimary }]}>
                    {activeSchedule?.waste_type || tr('General Waste', 'Karaniwang Basura')}
                  </Text>
                </View>

                {liveTruck ? (
                  <View style={styles.residentLiveDetails}>
                    <Text style={[styles.residentLiveDetailText, { color: textPrimary }]}>
                      {etaInfo
                        ? `${formatEta(etaInfo.duration, language)}${tr(' ETA', ' bago dumating')}`
                        : etaStatus}
                    </Text>
                    <Text style={[styles.residentLiveDetailText, { color: textPrimary }]} numberOfLines={1}>
                      {etaInfo
                        ? `${formatDistance(etaInfo.distance)} ${tr('away', 'ang layo')}`
                        : nearestPickupPoint
                          ? `${tr('Nearest pickup:', 'Pinakamalapit:')} ${nearestPickupPoint.code}`
                          : ''}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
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
          <View style={[styles.modalCard, { backgroundColor: cardBg }]}>
            <Text style={styles.modalTitle}>
              {tr('Report Route Issue', 'Mag-ulat ng Problema sa Ruta')}
            </Text>

            <Text style={[styles.modalDesc, { color: slateLabel }]}>
              {tr(
                'Log traffic delays, blocked alleys, or truck issues on West Bank Road:',
                'Iulat ang matinding trapiko, baradong daanan, o problema sa trak sa West Bank Road:'
              )}
            </Text>

            <TextInput
              style={[styles.modalInput, { color: textPrimary }]}
              value={issueText}
              onChangeText={setIssueText}
              placeholder={tr(
                'e.g., Heavy traffic near Floodway bridge',
                'hal., Matinding trapiko malapit sa Floodway bridge'
              )}
              placeholderTextColor={COLORS.lightPlaceholder}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setShowIssueModal(false)}
                style={styles.modalSecBtn}
              >
                <Text style={[styles.modalSecText, { color: slateLabel }]}>
                  {tr('Cancel', 'Kanselahin')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSendIssue}
                style={styles.modalPriBtn}
              >
                <Text style={styles.modalPriText}>
                  {tr('Send Report', 'Ipadala ang Ulat')}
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
    fontWeight: '900',
    color: COLORS.brandBlue,
  },

  etaContainer: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(35, 115, 220, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(35, 115, 220, 0.18)',
  },

  etaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  etaLabel: {
    flex: 1,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  etaLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  etaLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },

  etaLiveText: {
    fontSize: 9,
    fontWeight: '900',
    color: COLORS.brandBlue,
  },

  etaDistanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },

  etaDistanceText: {
    fontSize: 12,
    fontWeight: '800',
  },

  etaDestination: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 6,
  },

  etaStatusText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
  },

  etaUpdatedText: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 6,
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

  residentTrackerPanel: {
    width: '100%',
    paddingHorizontal: 2,
    paddingBottom: 2,
  },

  residentCardDivider: {
    height: 1,
    width: '100%',
    backgroundColor: COLORS.borderGrey,
    marginVertical: 9,
  },

  residentLiveStatus: {
    fontSize: 13,
    fontWeight: '900',
    marginTop: 1,
  },

  residentLiveDetails: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderGrey,
    marginTop: 8,
    paddingTop: 7,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },

  residentLiveDetailText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
  },

  residentScheduleHeading: {
    color: COLORS.brandBlue,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.3,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 14,
  },

  residentScheduleMainRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  residentScheduleDateLarge: {
    flex: 1,
    color: COLORS.brandBlue,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '900',
    textAlign: 'center',
  },

  residentScheduleTimeLarge: {
    flex: 1,
    color: COLORS.brandBlue,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '900',
    textAlign: 'center',
  },

  residentWasteTypeLarge: {
    color: COLORS.brandBlue,
    fontSize: 27,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 4,
  },

  trackerWaitingText: {
    color: COLORS.slateLabel,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 10,
  },

  residentTrackingHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 2,
  },

  residentTruckNameLarge: {
    color: COLORS.brandBlue,
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
  },

  trackingLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(22, 163, 74, 0.10)',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },

  trackingLiveText: {
    color: COLORS.onlineGreen,
    fontSize: 10,
    fontWeight: '900',
  },

  trackingEtaLabel: {
    color: COLORS.slateLabel,
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 12,
  },

  trackingEtaValue: {
    color: '#111827',
    fontSize: 27,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 5,
  },

  trackingDetailsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 13,
    gap: 10,
  },

  trackingDetailText: {
    flexShrink: 1,
    color: '#111827',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },

  trackingVerticalDivider: {
    width: 1,
    height: 22,
    backgroundColor: COLORS.borderGrey,
  },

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
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 112,
    maxWidth: 132,
  },

  routeBadgeActive: {
    backgroundColor: '#1456A0',
  },

  routeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },

  routeBadgeHint: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    marginTop: 3,
    letterSpacing: 0.5,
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