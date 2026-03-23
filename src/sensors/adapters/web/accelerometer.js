// ─── Web Accelerometer Adapter ──────────────────────────────────────
// Generic Sensor API (Accelerometer) with fallback to DeviceMotionEvent.
// Emits { x, y, z } in m/s².

import { SensorProvider } from '../../SensorProvider.js';

export class WebAccelerometer extends SensorProvider {
  constructor(opts = {}) {
    super('accelerometer', opts);

    this._sensor = null;
    this._onDeviceMotion = null;
    this._useGenericSensor = typeof globalThis.Accelerometer === 'function';
    this._useDeviceMotion = typeof globalThis.DeviceMotionEvent !== 'undefined';
    this.available = this._useGenericSensor || this._useDeviceMotion;
  }

  async start() {
    if (this.running) return;

    if (this._useGenericSensor) {
      try {
        this._sensor = new Accelerometer({ frequency: this.sampleRateHz });
        this._sensor.addEventListener('reading', () => {
          this._emit({
            x: this._sensor.x,
            y: this._sensor.y,
            z: this._sensor.z,
          });
        });
        this._sensor.addEventListener('error', (e) => {
          // Fall back to DeviceMotionEvent on permission/feature errors
          if (this._useDeviceMotion && !this.running) {
            this._startDeviceMotion();
          }
        });
        this._sensor.start();
        this.running = true;
        return;
      } catch {
        // Generic Sensor API failed — try fallback
      }
    }

    if (this._useDeviceMotion) {
      await this._startDeviceMotion();
      return;
    }

    this.available = false;
  }

  async _startDeviceMotion() {
    // iOS 13+ requires explicit permission
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      const permission = await DeviceMotionEvent.requestPermission();
      if (permission !== 'granted') {
        this.available = false;
        return;
      }
    }

    this._onDeviceMotion = (event) => {
      const acc = event.accelerationIncludingGravity;
      if (acc) {
        this._emit({
          x: acc.x ?? 0,
          y: acc.y ?? 0,
          z: acc.z ?? 0,
        });
      }
    };

    window.addEventListener('devicemotion', this._onDeviceMotion);
    this.running = true;
  }

  stop() {
    if (this._sensor) {
      this._sensor.stop();
      this._sensor = null;
    }
    if (this._onDeviceMotion) {
      window.removeEventListener('devicemotion', this._onDeviceMotion);
      this._onDeviceMotion = null;
    }
    this.running = false;
  }
}
