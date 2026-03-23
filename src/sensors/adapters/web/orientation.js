// ─── Web Orientation Adapter ────────────────────────────────────────
// Uses DeviceOrientationEvent. Emits { alpha, beta, gamma } in degrees.
// alpha: 0-360 (compass heading), beta: -180 to 180, gamma: -90 to 90.

import { SensorProvider } from '../../SensorProvider.js';

export class WebOrientation extends SensorProvider {
  constructor(opts = {}) {
    super('orientation', opts);

    this._onDeviceOrientation = null;
    this.available = typeof globalThis.DeviceOrientationEvent !== 'undefined';
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    // iOS 13+ requires explicit permission
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission !== 'granted') {
          this.available = false;
          return;
        }
      } catch {
        this.available = false;
        return;
      }
    }

    this._onDeviceOrientation = (event) => {
      this._emit({
        alpha: event.alpha ?? 0,
        beta: event.beta ?? 0,
        gamma: event.gamma ?? 0,
      });
    };

    window.addEventListener('deviceorientation', this._onDeviceOrientation);
    this.running = true;
  }

  stop() {
    if (this._onDeviceOrientation) {
      window.removeEventListener('deviceorientation', this._onDeviceOrientation);
      this._onDeviceOrientation = null;
    }
    this.running = false;
  }
}
