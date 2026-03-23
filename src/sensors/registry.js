// ─── Sensor Registry ─────────────────────────────────────────────────
// Auto-discovers available sensors on the current platform.
// Returns a Map<sensorName, SensorProvider>.

import { SENSOR_TYPES } from './SensorProvider.js';

export class SensorRegistry {
  /**
   * @param {string} [platform='auto'] - 'web' | 'react-native' | 'node' | 'auto'
   */
  constructor(platform = 'auto') {
    this.platform = platform === 'auto' ? detectPlatform() : platform;
    this._sensors = new Map();
    this._customSensors = new Map();
  }

  async discover() {
    const adapters = await this._loadAdapters();
    for (const [name, adapter] of Object.entries(adapters)) {
      if (adapter && adapter.available) {
        this._sensors.set(name, adapter);
      }
    }
    // Add custom sensors
    for (const [name, sensor] of this._customSensors) {
      this._sensors.set(name, sensor);
    }
    return this._sensors;
  }

  register(name, provider) {
    this._customSensors.set(name, provider);
    this._sensors.set(name, provider);
  }

  get(name) {
    return this._sensors.get(name) || null;
  }

  getAll() {
    return this._sensors;
  }

  has(name) {
    return this._sensors.has(name);
  }

  available() {
    return Array.from(this._sensors.keys());
  }

  async startAll() {
    const promises = [];
    for (const sensor of this._sensors.values()) {
      if (!sensor.running) promises.push(sensor.start());
    }
    await Promise.all(promises);
  }

  stopAll() {
    for (const sensor of this._sensors.values()) {
      if (sensor.running) sensor.stop();
    }
  }

  async _loadAdapters() {
    switch (this.platform) {
      case 'web':
        return loadWebAdapters();
      case 'react-native':
        return loadReactNativeAdapters();
      case 'node':
        return {}; // Node.js: register mock sensors manually
      default:
        return {};
    }
  }
}

async function loadWebAdapters() {
  const adapters = {};
  try {
    const { WebAccelerometer } = await import('./adapters/web/accelerometer.js');
    adapters.accelerometer = new WebAccelerometer();
  } catch { /* unavailable */ }
  try {
    const { WebGyroscope } = await import('./adapters/web/gyroscope.js');
    adapters.gyroscope = new WebGyroscope();
  } catch { /* unavailable */ }
  try {
    const { WebAmbientLight } = await import('./adapters/web/ambientLight.js');
    adapters.ambientLight = new WebAmbientLight();
  } catch { /* unavailable */ }
  try {
    const { WebProximity } = await import('./adapters/web/proximity.js');
    adapters.proximity = new WebProximity();
  } catch { /* unavailable */ }
  try {
    const { WebOrientation } = await import('./adapters/web/orientation.js');
    adapters.orientation = new WebOrientation();
  } catch { /* unavailable */ }
  try {
    const { WebTouch } = await import('./adapters/web/touch.js');
    adapters.touch = new WebTouch();
  } catch { /* unavailable */ }
  try {
    const { WebBattery } = await import('./adapters/web/battery.js');
    adapters.battery = new WebBattery();
  } catch { /* unavailable */ }
  try {
    const { WebMicrophone } = await import('./adapters/web/microphone.js');
    adapters.microphone = new WebMicrophone();
  } catch { /* unavailable */ }
  return adapters;
}

async function loadReactNativeAdapters() {
  return {}; // lazy-loaded when react-native integration is used
}

function detectPlatform() {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') return 'web';
  if (typeof navigator !== 'undefined' && navigator.product === 'ReactNative') return 'react-native';
  return 'node';
}
