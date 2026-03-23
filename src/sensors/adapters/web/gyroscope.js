// ─── Web Gyroscope Adapter ──────────────────────────────────────────
// Generic Sensor API (Gyroscope) with fallback to DeviceMotionEvent.rotationRate.
// Emits { x, y, z } in rad/s.

import { SensorProvider } from '../../SensorProvider.js';

export class WebGyroscope extends SensorProvider {
  constructor(opts = {}) {
    super('gyroscope', opts);

    this._sensor = null;
    this._onDeviceMotion = null;
    this._useGenericSensor = typeof globalThis.Gyroscope === 'function';
    this._useDeviceMotion = typeof globalThis.DeviceMotionEvent !== 'undefined';
    this.available = this._useGenericSensor || this._useDeviceMotion;
  }

  async start() {
    if (this.running) return;

    if (this._useGenericSensor) {
      try {
        this._sensor = new Gyroscope({ frequency: this.sampleRateHz });
        this._sensor.addEventListener('reading', () => {
          this._emit({
            x: this._sensor.x,
            y: this._sensor.y,
            z: this._sensor.z,
          });
        });
        this._sensor.addEventListener('error', () => {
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
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      const permission = await DeviceMotionEvent.requestPermission();
      if (permission !== 'granted') {
        this.available = false;
        return;
      }
    }

    // DeviceMotionEvent.rotationRate returns deg/s; convert to rad/s
    const DEG_TO_RAD = Math.PI / 180;

    this._onDeviceMotion = (event) => {
      const rot = event.rotationRate;
      if (rot) {
        this._emit({
          x: (rot.alpha ?? 0) * DEG_TO_RAD,
          y: (rot.beta ?? 0) * DEG_TO_RAD,
          z: (rot.gamma ?? 0) * DEG_TO_RAD,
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
