// ─── Environment Mapper ──────────────────────────────────────────────
// Indoor/outdoor detection, room size estimation (audio RT60),
// floor level tracking (barometric pressure delta).

import { KalmanFilter1D } from '../math/kalman.js';
import { mean, variance, cv } from '../math/statistics.js';
import { estimateRT60 } from '../math/dsp.js';
import { SIGNAL_EVENTS } from '../events/signals.js';

// Standard atmosphere: 1 floor ≈ 3.3m ≈ 0.4 hPa
const HPA_PER_FLOOR = 0.4;
const REFERENCE_PRESSURE = 1013.25; // hPa at sea level

export class EnvironmentMapper {
  constructor(opts = {}) {
    this.name = 'environment';
    this.eventName = SIGNAL_EVENTS.ENVIRONMENT_CHANGE;
    this.sampleRateHz = opts.micSampleRate ?? 1000;

    this._locationFilter = new KalmanFilter1D({ R: 0.3, Q: 0.1, x0: 0.5, P0: 10 }); // 0=indoor, 1=outdoor. High P0 → fast initial convergence
    this._basePressure = null;
    this._lastFloorLevel = 0;
    this._roomSize = null;
    this._lastLocation = null;
    this._confidence = 0;
  }

  update(fusedState, dt) {
    const { raw, buffers, timestamp } = fusedState;
    const features = this._extractFeatures(raw, buffers);
    const indoorScore = this._scoreIndoorOutdoor(features);

    // Kalman smooth the indoor/outdoor score
    this._locationFilter.filter(indoorScore);
    const smoothed = this._locationFilter.getState();
    const location = smoothed < 0.4 ? 'indoor' : smoothed > 0.6 ? 'outdoor' : this._lastLocation;
    this._lastLocation = location;

    // Room size from microphone RT60
    this._roomSize = this._estimateRoomSize(buffers.microphone || []);

    // Floor level from barometric pressure
    const floorData = this._estimateFloor(buffers.barometer || []);

    this._confidence = Math.min(1, 0.3 + features.featureCount * 0.15);

    return this.getSignal(timestamp, location, floorData);
  }

  _extractFeatures(raw, buffers) {
    const features = { lightCV: 0, magStability: 0, baroStability: 0, featureCount: 0 };

    // Ambient light variability
    const lightBuf = buffers.ambientLight || [];
    if (lightBuf.length >= 5) {
      const lux = lightBuf.map(s => s.lux);
      features.lightCV = cv(lux);
      features.featureCount++;
    }

    // Magnetic field stability (indoor buildings have more stable fields)
    const magBuf = buffers.magnetometer || [];
    if (magBuf.length >= 5) {
      const mags = magBuf.map(s => Math.sqrt((s.x||0)**2 + (s.y||0)**2 + (s.z||0)**2));
      features.magStability = 1 - Math.min(1, cv(mags) * 5); // higher = more stable
      features.featureCount++;
    }

    // Barometric pressure stability
    const baroBuf = buffers.barometer || [];
    if (baroBuf.length >= 5) {
      const pressures = baroBuf.map(s => s.pressure);
      features.baroStability = 1 - Math.min(1, cv(pressures) * 1000);
      features.featureCount++;
    }

    return features;
  }

  _scoreIndoorOutdoor(features) {
    // Score: 0 = confident indoor, 1 = confident outdoor
    let score = 0.5; // neutral
    let weight = 0;

    // High light variability → outdoor
    if (features.lightCV > 0) {
      if (features.lightCV > 0.10) score += 0.35;   // outdoor light CV is high
      else score -= 0.25;                             // stable indoor lighting
      weight++;
    }

    // Magnetic field stability: low CV = stable = indoor
    if (features.magStability > 0) {
      if (features.magStability > 0.85) score -= 0.2; // very stable = indoor
      else if (features.magStability < 0.6) score += 0.3; // unstable = outdoor
      weight++;
    }

    // Stable barometric pressure → indoor
    if (features.baroStability > 0) {
      if (features.baroStability > 0.8) score -= 0.15;
      else score += 0.1;
      weight++;
    }

    return Math.max(0, Math.min(1, score));
  }

  _estimateRoomSize(micBuf) {
    if (!micBuf || micBuf.length < 5) return null;

    // Get the latest spectrum data
    const latest = micBuf[micBuf.length - 1];
    if (!latest || !latest.spectrum) return null;

    const rt60 = estimateRT60(latest.spectrum, this.sampleRateHz);
    if (rt60 <= 0) return null;

    if (rt60 < 0.4) return 'small';   // ~0.3s: small room, office
    if (rt60 < 0.9) return 'medium';  // ~0.6s: living room, classroom
    return 'large';                     // ~1.5s+: auditorium, hall
  }

  _estimateFloor(baroBuf) {
    if (!baroBuf || baroBuf.length < 2) return { floorLevel: null, floorDelta: 0 };

    const pressures = baroBuf.map(s => s.pressure);
    const current = pressures[pressures.length - 1];

    // Set baseline on first reading
    if (this._basePressure === null) {
      this._basePressure = current;
    }

    const deltaHpa = this._basePressure - current; // positive = went up
    const floorLevel = Math.round(deltaHpa / HPA_PER_FLOOR);
    const floorDelta = floorLevel - this._lastFloorLevel;
    this._lastFloorLevel = floorLevel;

    return { floorLevel, floorDelta };
  }

  getSignal(timestamp, location, floorData) {
    return {
      location: location || this._lastLocation,
      roomSize: this._roomSize,
      floorLevel: floorData?.floorLevel ?? null,
      floorDelta: floorData?.floorDelta ?? 0,
      confidence: this._confidence,
      timestamp: timestamp || 0,
    };
  }

  reset() {
    this._locationFilter = new KalmanFilter1D({ R: 0.3, Q: 0.1, x0: 0.5, P0: 10 });
    this._basePressure = null;
    this._lastFloorLevel = 0;
    this._roomSize = null;
    this._lastLocation = null;
    this._confidence = 0;
  }
}
