// ─── Context Detector ────────────────────────────────────────────────
// Activity classification: walking, running, cycling, driving, sitting, lying_down.
// NOT from GPS. From accelerometer + barometer + gyroscope fusion with Kalman filter.

import { KalmanFilter1D } from '../math/kalman.js';
import { mean, variance, cv } from '../math/statistics.js';
import { autocorrelation, bandpassEnergy, fft, dominantFrequency } from '../math/dsp.js';
import { SIGNAL_EVENTS, ACTIVITIES } from '../events/signals.js';

export class ContextDetector {
  constructor(opts = {}) {
    this.name = 'context';
    this.eventName = SIGNAL_EVENTS.CONTEXT_CHANGE;
    this.holdMs = opts.holdMs ?? 2000;
    this.minConfidence = opts.minConfidence ?? 0.5;

    // Kalman-smoothed activity probabilities
    this._filters = {};
    for (const activity of ACTIVITIES) {
      this._filters[activity] = new KalmanFilter1D({ R: 0.3, Q: 0.05, x0: activity === 'sitting' ? 0.5 : 0, P0: 1 });
    }

    this._currentActivity = 'sitting';
    this._currentConfidence = 0;
    this._activityStartTime = 0;
    this._lastChangeTime = 0;
  }

  update(fusedState, dt) {
    const { imu, raw, buffers, timestamp } = fusedState;

    // Compute raw features
    const features = this._extractFeatures(imu, raw, buffers);

    // Score each activity
    const scores = this._scoreActivities(features);

    // Kalman-smooth scores
    for (const activity of ACTIVITIES) {
      this._filters[activity].filter(scores[activity]);
    }

    // Pick best activity (with hysteresis)
    let bestActivity = this._currentActivity;
    let bestScore = 0;
    for (const activity of ACTIVITIES) {
      const smoothed = this._filters[activity].getState();
      if (smoothed > bestScore) {
        bestScore = smoothed;
        bestActivity = activity;
      }
    }

    // Apply hold time (prevent rapid flickering)
    const holdElapsed = timestamp - this._lastChangeTime;
    if (bestActivity !== this._currentActivity && holdElapsed > this.holdMs) {
      this._currentActivity = bestActivity;
      this._activityStartTime = timestamp;
      this._lastChangeTime = timestamp;
    }

    this._currentConfidence = Math.min(1, Math.max(0, bestScore));

    return this.getSignal(timestamp);
  }

  _extractFeatures(imu, raw, buffers) {
    const features = {
      motionVariance: 0,
      stepFrequency: null,
      gravityAxis: 'z',
      baroRate: 0,
      accelMagnitudes: [],
      vibrationEnergy: 0,
    };

    if (imu) {
      features.motionVariance = imu.motionVariance;
      features.stepFrequency = imu.stepFrequency;
      features.gravityAxis = imu.gravityAxis;
    }

    // Accelerometer magnitude history
    const accelBuf = buffers.accelerometer || [];
    if (accelBuf.length >= 10) {
      features.accelMagnitudes = accelBuf.map(s =>
        Math.sqrt((s.x || 0) ** 2 + (s.y || 0) ** 2 + (s.z || 0) ** 2)
      );

      // Vibration energy in engine band (20-50 Hz)
      if (features.accelMagnitudes.length >= 64) {
        const recent = features.accelMagnitudes.slice(-64);
        const result = fft(recent);
        features.vibrationEnergy = bandpassEnergy(result.magnitudes, 20, 50, 60, result.N);
      }
    }

    // Barometric pressure rate of change
    const baroBuf = buffers.barometer || [];
    if (baroBuf.length >= 5) {
      const pressures = baroBuf.slice(-20).map(s => s.pressure);
      const diffs = [];
      for (let i = 1; i < pressures.length; i++) diffs.push(pressures[i] - pressures[i - 1]);
      features.baroRate = mean(diffs.map(Math.abs));
    }

    return features;
  }

  _scoreActivities(f) {
    const scores = {};

    // Walking: periodic steps at 1.5-2.5 Hz, moderate motion
    scores.walking = 0;
    if (f.stepFrequency && f.stepFrequency >= 1.3 && f.stepFrequency <= 2.8) {
      scores.walking += 0.6;
    }
    if (f.motionVariance > 0.1 && f.motionVariance < 3) scores.walking += 0.2;
    if (f.gravityAxis === 'z') scores.walking += 0.1;
    if (f.baroRate < 0.02) scores.walking += 0.1;

    // Running: faster steps at 2.5-3.8 Hz, high motion
    scores.running = 0;
    if (f.stepFrequency && f.stepFrequency >= 2.5 && f.stepFrequency <= 3.8) {
      scores.running += 0.6;
    }
    if (f.motionVariance > 2) scores.running += 0.3;
    if (f.gravityAxis === 'z') scores.running += 0.1;

    // Cycling: pedaling cadence 1-2 Hz, moderate motion, barometric changes
    scores.cycling = 0;
    if (f.stepFrequency && f.stepFrequency >= 0.8 && f.stepFrequency <= 2.0) {
      scores.cycling += 0.3;
    }
    if (f.motionVariance > 0.3 && f.motionVariance < 2) scores.cycling += 0.2;
    if (f.baroRate > 0.01 && f.baroRate < 0.05) scores.cycling += 0.3;

    // Driving: low motion, engine vibration, smooth barometric changes
    scores.driving = 0;
    if (f.motionVariance < 0.1) scores.driving += 0.3;
    if (f.vibrationEnergy > 0.001) scores.driving += 0.3;
    if (f.baroRate > 0.005 && f.baroRate < 0.03) scores.driving += 0.2;
    if (!f.stepFrequency) scores.driving += 0.2;

    // Sitting: very low motion, no steps, gravity on Z
    scores.sitting = 0;
    if (f.motionVariance < 0.05) scores.sitting += 0.4;
    if (!f.stepFrequency) scores.sitting += 0.3;
    if (f.gravityAxis === 'z') scores.sitting += 0.2;
    if (f.baroRate < 0.005) scores.sitting += 0.1;

    // Lying down: gravity on X or Y axis, very low motion
    scores.lying_down = 0;
    if (f.gravityAxis === 'x' || f.gravityAxis === 'y') scores.lying_down += 0.5;
    if (f.motionVariance < 0.02) scores.lying_down += 0.3;
    if (!f.stepFrequency) scores.lying_down += 0.2;

    return scores;
  }

  getSignal(timestamp) {
    return {
      activity: this._currentActivity,
      confidence: this._currentConfidence,
      duration: timestamp ? timestamp - this._activityStartTime : 0,
      timestamp: timestamp || 0,
    };
  }

  reset() {
    for (const activity of ACTIVITIES) {
      this._filters[activity] = new KalmanFilter1D({ R: 0.3, Q: 0.05, x0: activity === 'sitting' ? 0.5 : 0, P0: 1 });
    }
    this._currentActivity = 'sitting';
    this._currentConfidence = 0;
    this._activityStartTime = 0;
    this._lastChangeTime = 0;
  }
}
