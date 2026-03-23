// ─── Web Magnetometer Adapter ───────────────────────────────────────
// Generic Sensor API (Magnetometer). Emits { x, y, z } in µT.
// Limited browser support: Chrome 67+ behind flag, requires HTTPS.

import { SensorProvider } from '../../SensorProvider.js';

export class WebMagnetometer extends SensorProvider {
  constructor(opts = {}) {
    super('magnetometer', opts);

    this._sensor = null;
    this.available = typeof globalThis.Magnetometer === 'function';
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    try {
      this._sensor = new Magnetometer({ frequency: this.sampleRateHz });
      this._sensor.addEventListener('reading', () => {
        this._emit({
          x: this._sensor.x,
          y: this._sensor.y,
          z: this._sensor.z,
        });
      });
      this._sensor.addEventListener('error', () => {
        this.available = false;
        this.running = false;
      });
      this._sensor.start();
      this.running = true;
    } catch {
      this.available = false;
    }
  }

  stop() {
    if (this._sensor) {
      this._sensor.stop();
      this._sensor = null;
    }
    this.running = false;
  }
}
