// ─── Web Barometer Adapter ──────────────────────────────────────────
// Uses the experimental Barometer API if available (not in any stable
// browser as of 2025). Falls back to checking for pressure data from
// AbsoluteOrientationSensor. Emits { pressure } in hPa.
//
// Browser support is extremely limited — this adapter will report
// available=false on most user agents. React Native / native apps
// should use platform-specific barometer APIs instead.

import { SensorProvider } from '../../SensorProvider.js';

export class WebBarometer extends SensorProvider {
  constructor(opts = {}) {
    super('barometer', opts);

    this._sensor = null;
    this._useBarometer = typeof globalThis.Barometer === 'function';
    this._usePressure = typeof globalThis.PressureSensor === 'function';
    this.available = this._useBarometer || this._usePressure;
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    try {
      if (this._useBarometer) {
        this._sensor = new Barometer({ frequency: this.sampleRateHz });
      } else if (this._usePressure) {
        this._sensor = new PressureSensor({ frequency: this.sampleRateHz });
      }

      if (this._sensor) {
        this._sensor.addEventListener('reading', () => {
          this._emit({
            pressure: this._sensor.pressure,
          });
        });
        this._sensor.addEventListener('error', () => {
          this.available = false;
          this.running = false;
        });
        this._sensor.start();
        this.running = true;
      }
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
