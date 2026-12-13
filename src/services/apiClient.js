import AsyncStorage from '@react-native-async-storage/async-storage';

// Connected REST API base connecting React Native users/drivers with React Admin Web
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://api.gttms-cainta.local/v1';

const OFFLINE_QUEUE_KEY = '@gttms_offline_telemetry_queue';

async function safeRequest(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
      ...options,
    });
    if (!res.ok) {
      return { connected: false, status: res.status };
    }
    const data = await res.json();
    return { connected: true, data };
  } catch {
    return { connected: false, offline: true };
  } finally {
    clearTimeout(timeout);
  }
}

export const gttmsApi = {
  async syncRegistration(account) {
    return safeRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(account),
    });
  },

  async requestAdminPasswordReset({ contact, channel }) {
    // Dispatches reset request to Barangay Admin Web / Auth API via phone or email (Staff)
    return safeRequest('/auth/admin-reset-request', {
      method: 'POST',
      body: JSON.stringify({ contact, channel }),
    });
  },

  async requestResidentOtpReset({ phone }) {
    // Sends SMS OTP to a registered Resident mobile number
    return safeRequest('/auth/resident-otp-request', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  },

  async verifyResidentOtpReset({ phone, otp, newPassword }) {
    // Verifies SMS OTP and sets new Resident password
    return safeRequest('/auth/resident-otp-reset', {
      method: 'POST',
      body: JSON.stringify({ phone, otp, newPassword }),
    });
  },

  async streamDriverTelemetry(payload) {
    const result = await safeRequest('/telemetry/gps', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (!result.connected) {
      // Offline telemetry buffering along West Bank Road signal dead zones
      const existingRaw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
      const queue = existingRaw ? JSON.parse(existingRaw) : [];
      queue.push({ ...payload, queuedAt: new Date().toISOString() });
      await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
      return { synced: false, queuedCount: queue.length };
    }

    // Flush any previously buffered offline packets when 4G/5G returns
    const queuedCount = await this.flushOfflineQueue();
    return { synced: true, flushedCount: queuedCount };
  },

  async flushOfflineQueue() {
    const existingRaw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!existingRaw) return 0;
    const queue = JSON.parse(existingRaw);
    if (!queue.length) return 0;

    const batchRes = await safeRequest('/telemetry/gps/batch', {
      method: 'POST',
      body: JSON.stringify({ packets: queue }),
    });

    if (batchRes.connected) {
      await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
      return queue.length;
    }
    return 0;
  },

  async submitIssueReport({ stopCode, description }) {
    return safeRequest('/trips/report-issue', {
      method: 'POST',
      body: JSON.stringify({ stopCode, description, reportedAt: new Date().toISOString() }),
    });
  },
};
