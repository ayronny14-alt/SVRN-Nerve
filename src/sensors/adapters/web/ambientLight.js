// ─── Web Ambient Light Adapter ──────────────────────────────────────
// Generic Sensor API (AmbientLightSensor). Emits { lux }.
// Chrome 56+ behind flag, Firefox behind flag, requires HTTPS.

import { SensorProvider } from '../../SensorProvider.js';

export class WebAmbientLight extends SensorProvider {
  constructor(opts = {}) {
    super('ambientLight', opts);

    this._sensor = null;
    this.available = typeof globalThis.AmbientLightSensor === 'function';
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    try {
      this._sensor = new AmbientLightSensor({ frequency: this.sampleRateHz });
      this._sensor.addEventListener('reading', () => {
        this._emit({
          lux: this._sensor.illuminance,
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
