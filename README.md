# GTTMS React Native App

React Native (Expo) mobile application for **GTTMS: Real-Time Garbage Truck Tracking and Management System for West Bank Road, Barangay San Andres, Cainta, Rizal**.

## Key Features & Capstone Alignments
- **High-Contrast Bold HCI Typography**: Bold text hierarchy (`fontWeight: 700 / 800`) across inputs, navigation bars, role pills, telemetry cards, and buttons for outdoor mobile legibility in both Light and Dark themes.
- **Role-Based Views**:
  - **Guest**: Live route map, truck ETA/distance banners, and weekly collection schedule without sign-in.
  - **Resident**: Self-registration (`+63` mobile OTP or email), offline-resilient notification preferences, and route/schedule alerts.
  - **Driver (Staff)**: Admin-verified staff sign-in (`Staff Verified`), GPS telemetry sharing toggle, pickup stop stepper (`A`–`E`), truck load fill-percentage reporting, and **Offline Telemetry Buffer Queue** persisted with `AsyncStorage` and synced via REST API.
- **Account Management & Security**:
  - **Admin Password Reset**: Forgot Password modal sends a reset request via registered **phone number (`+63`) or email** (`POST /api/v1/auth/admin-password-reset`).
  - **Staff-Only Verification**: Residents self-verify via OTP; only Staff/Driver accounts require Barangay Admin verification.
  - **1-Month Inactivity Removal**: `pruneInactiveAccounts` automatically removes accounts inactive for `>= 30` days.

## Project Structure
```
GTTMS-React-Native-APP/
├── App.js                        # Root app state, AsyncStorage session & offline sync
├── app.json                      # Expo app configuration (com.gttms.reactnative)
├── assets/                       # GTTMS logos, map background, and icons
├── src/
│   ├── components/
│   │   └── GttmsComponents.js    # Bold HCI inputs, buttons, day grid, bottom nav, SVG route overlay
│   ├── models/
│   │   └── gttmsData.js          # Domain models, auth/registration/retention logic, Route A & schedules
│   ├── screens/
│   │   ├── AuthScreens.js        # Login (with Admin Password Reset modal) & Resident Sign Up
│   │   ├── MapScreen.js          # Interactive West Bank Rd. tracking map & Driver control panel
│   │   ├── ScheduleScreen.js     # 7-day collection schedule & stop ETA list
│   │   └── SettingsScreen.js     # Dark mode, notification threshold, account & logout settings
│   ├── services/
│   │   └── apiClient.js          # REST API client + AsyncStorage offline telemetry queue
│   └── theme/
│       └── colors.js             # High-contrast GTTMS Light & Dark palettes
└── tests/
    └── gttmsData.test.mjs        # Unit tests (node --test)
```

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure REST API URL (optional)**
   Set `EXPO_PUBLIC_GTTMS_API_URL` in your environment (defaults to `https://api.gttms-cainta.local/v1` and seamlessly buffers offline telemetry/auth requests when offline).

3. **Run on your phone (Expo Go)**
   ```bash
   npx expo start
   ```
   Scan the QR code in **Expo Go** on Android/iOS (both devices on the same Wi-Fi, or pass `--tunnel`).

4. **Run unit tests**
   ```bash
   npm test
   ```
