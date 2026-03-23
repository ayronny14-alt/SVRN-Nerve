// ─── Simulated Sensor Providers for Node.js ─────────────────────────
// Deterministic, reproducible sensor data for testing. Uses seeded LCG
// PRNG so tests are repeatable. Same pattern as pulse's test generators.

import { SensorProvider } from '../../SensorProvider.js';

export class SimulatedSensorProvider extends SensorProvider {
  /**
   * @param {string} name
   * @param {object} opts
   * @param {Function} opts.generator - (t, dt, rng) => sample object
   * @param {number}   [opts.sampleRateHz=60]
   * @param {number}   [opts.seed=42]
   */
  constructor(name, opts = {}) {
    super(name, { sampleRateHz: opts.sampleRateHz ?? 60 });
    this._generator = opts.generator;
    this._seed = opts.seed ?? 42;
    this._rng = makeLcg(this._seed);
    this._interval = null;
    this._t = 0;
    this.available = true;
  }

  async start() {
    if (this.running) return;
    this.running = true;
    this._t = 0;
    this._rng = makeLcg(this._seed);
    const dtMs = 1000 / this.sampleRateHz;
    this._interval = setInterval(() => {
      const dt = dtMs / 1000;
      this._t += dt;
      const sample = this._generator(this._t, dt, this._rng);
      if (sample) this._emit(sample);
    }, dtMs);
  }

  stop() {
    if (this._interval) clearInterval(this._interval);
    this._interval = null;
    this.running = false;
  }

  /** Feed a single sample manually (for synchronous testing) */
  feed(sample) {
    this._emit(sample);
  }

  /** Generate N samples synchronously and return them */
  generateSync(n) {
    const dt = 1 / this.sampleRateHz;
    const samples = [];
    for (let i = 0; i < n; i++) {
      this._t += dt;
      const sample = this._generator(this._t, dt, this._rng);
      if (sample) {
        const stamped = { t: this._t * 1000, sensor: this.name, ...sample };
        this._lastSample = stamped;
        samples.push(stamped);
        for (const cb of this._listeners) {
          try { cb(stamped); } catch { /* listener errors must not break generation */ }
        }
      }
    }
    return samples;
  }
}

// ─── Scenario generators ─────────────────────────────────────────────

export function walkingAccelGenerator(t, dt, rng) {
  const stepFreq = 2.0; // Hz (normal walking)
  const phase = 2 * Math.PI * stepFreq * t;
  return {
    x: 0.5 * Math.sin(phase * 0.7) + gauss(rng) * 0.1,
    y: 2.0 * Math.sin(phase) + gauss(rng) * 0.3,         // dominant vertical bounce
    z: 9.81 + 0.8 * Math.sin(phase * 1.3) + gauss(rng) * 0.15,
  };
}

export function runningAccelGenerator(t, dt, rng) {
  const stepFreq = 3.0; // Hz
  const phase = 2 * Math.PI * stepFreq * t;
  return {
    x: 1.5 * Math.sin(phase * 0.8) + gauss(rng) * 0.3,
    y: 5.0 * Math.sin(phase) + gauss(rng) * 0.5,
    z: 9.81 + 2.5 * Math.sin(phase * 1.2) + gauss(rng) * 0.3,
  };
}

export function drivingAccelGenerator(t, dt, rng) {
  // Low-freq vibration (engine ~25Hz aliased down) + smooth accelerations
  return {
    x: 0.05 * Math.sin(2 * Math.PI * 25 * t) + gauss(rng) * 0.02,
    y: 0.03 * Math.sin(2 * Math.PI * 0.1 * t) + gauss(rng) * 0.015,
    z: 9.81 + 0.02 * Math.sin(2 * Math.PI * 30 * t) + gauss(rng) * 0.01,
  };
}

export function sittingAccelGenerator(t, dt, rng) {
  return {
    x: gauss(rng) * 0.01,
    y: gauss(rng) * 0.01,
    z: 9.81 + gauss(rng) * 0.005,
  };
}

export function lyingDownAccelGenerator(t, dt, rng) {
  // Gravity on Y axis (device on its side)
  return {
    x: gauss(rng) * 0.005,
    y: 9.81 + gauss(rng) * 0.003,
    z: gauss(rng) * 0.005,
  };
}

export function walkingGyroGenerator(t, dt, rng) {
  const stepFreq = 2.0;
  const phase = 2 * Math.PI * stepFreq * t;
  return {
    x: 0.3 * Math.sin(phase) + gauss(rng) * 0.05,
    y: 0.1 * Math.cos(phase * 0.5) + gauss(rng) * 0.03,
    z: 0.15 * Math.sin(phase * 1.5) + gauss(rng) * 0.04,
  };
}

export function stationaryGyroGenerator(t, dt, rng) {
  return { x: gauss(rng) * 0.002, y: gauss(rng) * 0.002, z: gauss(rng) * 0.002 };
}

export function walkingBaroGenerator(t, dt, rng) {
  // Slight pressure fluctuation from movement
  return { pressure: 1013.25 + gauss(rng) * 0.05 };
}

export function drivingBaroGenerator(t, dt, rng) {
  // Smooth pressure change from elevation changes on road
  return { pressure: 1013.25 - 0.5 * Math.sin(2 * Math.PI * 0.02 * t) + gauss(rng) * 0.02 };
}

export function floorChangeBaroGenerator(t, dt, rng) {
  // Step function: floor changes every 10s (0.4 hPa per floor)
  const floor = Math.floor(t / 10);
  return { pressure: 1013.25 - floor * 0.4 + gauss(rng) * 0.02 };
}

export function indoorLightGenerator(t, dt, rng) {
  return { lux: 300 + gauss(rng) * 20 }; // stable artificial light
}

export function outdoorLightGenerator(t, dt, rng) {
  // High variability from clouds, sun, shadows
  return { lux: 10000 + 5000 * Math.sin(2 * Math.PI * 0.05 * t) + gauss(rng) * 2000 };
}

export function screenFacingTouchGenerator(t, dt, rng) {
  return { pressure: 0.3 + Math.abs(gauss(rng)) * 0.15, x: 200 + gauss(rng) * 50, y: 400 + gauss(rng) * 80 };
}

export function highArousalTouchGenerator(t, dt, rng) {
  return { pressure: 0.5 + gauss(rng) * 0.3, x: 200 + gauss(rng) * 100, y: 400 + gauss(rng) * 150 };
}

export function calmTouchGenerator(t, dt, rng) {
  return { pressure: 0.3 + gauss(rng) * 0.02, x: 200 + gauss(rng) * 10, y: 400 + gauss(rng) * 10 };
}

export function calmScrollGenerator(t, dt, rng) {
  return { velocityY: -200 + gauss(rng) * 20 }; // smooth scrolling
}

export function jerkyScrollGenerator(t, dt, rng) {
  return { velocityY: -200 + gauss(rng) * 150 }; // erratic scrolling
}

export function calmTypingGenerator(t, dt, rng) {
  return { iki: 150 + gauss(rng) * 15 }; // consistent rhythm
}

export function stressedTypingGenerator(t, dt, rng) {
  return { iki: 150 + gauss(rng) * 80 }; // irregular rhythm
}

export function indoorMagGenerator(t, dt, rng) {
  // Indoor: stable magnetic field (building steel structure)
  return { x: 25 + gauss(rng) * 0.5, y: -10 + gauss(rng) * 0.5, z: 40 + gauss(rng) * 0.5 };
}

export function outdoorMagGenerator(t, dt, rng) {
  // Outdoor: more variation from movement through earth's field
  return { x: 25 + 5 * Math.sin(0.3 * t) + gauss(rng) * 2, y: -10 + gauss(rng) * 3, z: 40 + gauss(rng) * 2 };
}

export function proximityNearGenerator() {
  return { near: true, distance: 0 };
}

export function proximityFarGenerator() {
  return { near: false, distance: 50 };
}

// Small room: short RT60 (~0.3s)
export function smallRoomMicGenerator(t, dt, rng) {
  const rt60 = 0.3;
  const decayRate = Math.log(0.001) / rt60;
  const spectrum = Array.from({ length: 64 }, (_, i) =>
    Math.exp(decayRate * i * 0.01) * (0.5 + rng() * 0.5)
  );
  return { spectrum };
}

// Large room: long RT60 (~1.5s)
export function largeRoomMicGenerator(t, dt, rng) {
  const rt60 = 1.5;
  const decayRate = Math.log(0.001) / rt60;
  const spectrum = Array.from({ length: 64 }, (_, i) =>
    Math.exp(decayRate * i * 0.01) * (0.5 + rng() * 0.5)
  );
  return { spectrum };
}

// ─── PRNG helpers (deterministic, reproducible) ──────────────────────

export function makeLcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

export function gauss(rng) {
  const u1 = rng() || 1e-10;
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
