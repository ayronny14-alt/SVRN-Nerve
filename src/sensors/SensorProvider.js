// ─── SensorProvider ──────────────────────────────────────────────────
// Base class for all sensor adapters. Every platform (Web, React Native,
// Node.js mock) implements this contract.

export class SensorProvider {
  /**
   * @param {string} name - Sensor identifier (e.g., 'accelerometer', 'gyroscope')
   * @param {object} [opts]
   * @param {number} [opts.sampleRateHz=60] - Desired sampling rate
   */
  constructor(name, opts = {}) {
    this.name = name;
    this.sampleRateHz = opts.sampleRateHz ?? 60;
    this.available = false;
    this.running = false;
    this._listeners = [];
    this._lastSample = null;
  }

  async start() { throw new Error(`${this.name}: start() not implemented`); }
  stop() { throw new Error(`${this.name}: stop() not implemented`); }

  isAvailable() { return this.available; }
  isRunning() { return this.running; }

  onData(cb) {
    this._listeners.push(cb);
    return () => { this._listeners = this._listeners.filter(l => l !== cb); };
  }

  _emit(sample) {
    const stamped = { t: _now(), sensor: this.name, ...sample };
    this._lastSample = stamped;
    for (let i = 0; i < this._listeners.length; i++) {
      try { this._listeners[i](stamped); } catch { /* listener errors must not break sensor */ }
    }
  }

  getLastSample() { return this._lastSample; }

  /** Remove all listeners and stop. */
  destroy() {
    try { this.stop(); } catch { /* ok */ }
    this._listeners = [];
    this._lastSample = null;
    this.running = false;
  }
}

// ─── Sensor types and their expected sample shapes ───────────────────

export const SENSOR_TYPES = {
  accelerometer:  { axes: ['x', 'y', 'z'], unit: 'm/s²' },
  gyroscope:      { axes: ['x', 'y', 'z'], unit: 'rad/s' },
  magnetometer:   { axes: ['x', 'y', 'z'], unit: 'µT' },
  barometer:      { axes: ['pressure'],     unit: 'hPa' },
  ambientLight:   { axes: ['lux'],          unit: 'lux' },
  proximity:      { axes: ['near', 'distance'], unit: 'cm' },
  microphone:     { axes: ['spectrum'],     unit: 'dB' },
  orientation:    { axes: ['alpha', 'beta', 'gamma'], unit: 'deg' },
  touch:          { axes: ['pressure', 'x', 'y'], unit: 'mixed' },
  battery:        { axes: ['level', 'charging', 'dischargeRate'], unit: 'mixed' },
};

// High-res timer (works in both browser and Node.js)
function _now() {
  if (typeof performance !== 'undefined' && performance.now) return performance.now();
  const [s, ns] = process.hrtime();
  return s * 1000 + ns / 1e6;
}
