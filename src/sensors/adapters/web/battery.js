// ─── Web Battery Adapter ────────────────────────────────────────────
// Uses the Battery Status API (navigator.getBattery()).
// Emits { level, charging, dischargeRate }.
// level: 0-1, charging: boolean, dischargeRate: seconds until empty (Infinity if charging).

import { SensorProvider } from '../../SensorProvider.js';

export class WebBattery extends SensorProvider {
  constructor(opts = {}) {
    super('battery', opts);

    this._battery = null;
    this._interval = null;
    this._onLevelChange = null;
    this._onChargingChange = null;

    this.available = typeof navigator !== 'undefined'
      && typeof navigator.getBattery === 'function';
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    try {
      this._battery = await navigator.getBattery();

      const emitCurrent = () => {
        this._emit({
          level: this._battery.level,
          charging: this._battery.charging,
          dischargeRate: this._battery.dischargingTime ?? Infinity,
        });
      };

      // Emit on change events
      this._onLevelChange = () => emitCurrent();
      this._onChargingChange = () => emitCurrent();
      this._battery.addEventListener('levelchange', this._onLevelChange);
      this._battery.addEventListener('chargingchange', this._onChargingChange);
      this._battery.addEventListener('dischargingtimechange', this._onLevelChange);

      // Also poll at configured rate (battery events are infrequent)
      const intervalMs = Math.round(1000 / Math.min(this.sampleRateHz, 1));
      this._interval = setInterval(emitCurrent, intervalMs);

      // Emit initial reading
      emitCurrent();
      this.running = true;
    } catch {
      this.available = false;
    }
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
    if (this._battery) {
      if (this._onLevelChange) {
        this._battery.removeEventListener('levelchange', this._onLevelChange);
        this._battery.removeEventListener('dischargingtimechange', this._onLevelChange);
      }
      if (this._onChargingChange) {
        this._battery.removeEventListener('chargingchange', this._onChargingChange);
      }
      this._battery = null;
    }
    this._onLevelChange = null;
    this._onChargingChange = null;
    this.running = false;
  }
}
