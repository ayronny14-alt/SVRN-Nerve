// ─── Web Proximity Adapter ──────────────────────────────────────────
// ProximitySensor API. Emits { near, distance }.
// Extremely limited support: Firefox on Android only as of 2025.

import { SensorProvider } from '../../SensorProvider.js';

export class WebProximity extends SensorProvider {
  constructor(opts = {}) {
    super('proximity', opts);

    this._sensor = null;
    this._onDeviceProximity = null;

    // Check for Generic Sensor API ProximitySensor
    this._useGenericSensor = typeof globalThis.ProximitySensor === 'function';
    // Fallback: legacy deviceproximity event (Firefox, deprecated)
    this._useLegacy = typeof globalThis.ondeviceproximity !== 'undefined'
      || ('ondeviceproximity' in (globalThis.window || {}));

    this.available = this._useGenericSensor || this._useLegacy;
  }

  async start() {
    if (this.running) return;

    if (this._useGenericSensor) {
      try {
        this._sensor = new ProximitySensor({ frequency: this.sampleRateHz });
        this._sensor.addEventListener('reading', () => {
          this._emit({
            near: this._sensor.near ?? (this._sensor.distance < 5),
            distance: this._sensor.distance ?? (this._sensor.near ? 0 : 100),
          });
        });
        this._sensor.addEventListener('error', () => {
          this.available = false;
          this.running = false;
        });
        this._sensor.start();
        this.running = true;
        return;
      } catch {
        // Fall through to legacy
      }
    }

    if (this._useLegacy) {
      this._onDeviceProximity = (event) => {
        this._emit({
          near: event.near ?? (event.value < event.max * 0.1),
          distance: event.value ?? 0,
        });
      };
      window.addEventListener('deviceproximity', this._onDeviceProximity);
      this.running = true;
      return;
    }

    this.available = false;
  }

  stop() {
    if (this._sensor) {
      this._sensor.stop();
      this._sensor = null;
    }
    if (this._onDeviceProximity) {
      window.removeEventListener('deviceproximity', this._onDeviceProximity);
      this._onDeviceProximity = null;
    }
    this.running = false;
  }
}
