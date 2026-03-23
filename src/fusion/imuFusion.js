// ─── IMU Fusion ──────────────────────────────────────────────────────
// Fuses accelerometer + gyroscope (+ optional magnetometer) into:
//   - Orientation (pitch, roll)
//   - Linear acceleration (gravity removed)
//   - Motion magnitude and step detection

import { ComplementaryFilter, removeGravity, magnitude } from '../math/complementaryFilter.js';
import { autocorrelation } from '../math/dsp.js';
import { mean, variance } from '../math/statistics.js';

export class IMUFusion {
  constructor(opts = {}) {
    this._cf = new ComplementaryFilter(opts.alpha ?? 0.98);
    this._lastT = null;
    this._accelMagBuffer = [];
    this._maxBufferSize = opts.bufferSize ?? 256;
    this._stepFreq = null;
    this._motionVariance = 0;
  }

  update(accel, gyro, timestamp) {
    // Guard against NaN/undefined sensor readings
    if (!accel || !gyro) return this.getState();
    const ax = accel.x || 0, ay = accel.y || 0, az = accel.z || 0;
    const gx = gyro.x || 0, gy = gyro.y || 0, gz = gyro.z || 0;
    if (ax !== ax || ay !== ay || az !== az || gx !== gx || gy !== gy || gz !== gz) return this.getState();

    const dt = this._lastT !== null ? (timestamp - this._lastT) / 1000 : 0.016;
    this._lastT = timestamp;

    if (dt <= 0 || dt > 1) return this.getState(); // skip bad timestamps

    // Update orientation (with guarded values)
    const safeAccel = { x: ax, y: ay, z: az };
    const safeGyro = { x: gx, y: gy, z: gz };
    this._cf.update(safeAccel, safeGyro, dt);
    const { pitch, roll } = this._cf.getOrientation();

    // Compute linear acceleration (gravity removed)
    const linearAccel = removeGravity(safeAccel, pitch, roll);

    // Track acceleration magnitude for step detection
    const accelMag = magnitude(safeAccel);
    this._accelMagBuffer.push(accelMag);
    if (this._accelMagBuffer.length > this._maxBufferSize) {
      this._accelMagBuffer.shift();
    }

    // Motion variance (how much the device is moving)
    if (this._accelMagBuffer.length >= 10) {
      this._motionVariance = variance(this._accelMagBuffer.slice(-60));
    }

    // Step frequency detection via autocorrelation
    if (this._accelMagBuffer.length >= 120) {
      this._stepFreq = this._detectStepFrequency();
    }

    return this.getState();
  }

  _detectStepFrequency() {
    const buf = this._accelMagBuffer.slice(-120);
    const sampleRate = 60; // Hz (assumed)

    // Look for peaks in autocorrelation at walking/running frequencies
    // Walking: 1.5-2.5 Hz → lags 24-40 at 60Hz
    // Running: 2.5-3.5 Hz → lags 17-24 at 60Hz
    let bestAC = 0, bestLag = 0;
    for (let lag = 12; lag <= 50; lag++) {
      const ac = autocorrelation(buf, lag);
      if (ac > bestAC) { bestAC = ac; bestLag = lag; }
    }

    if (bestAC < 0.3) return null; // no clear periodicity

    return sampleRate / bestLag; // convert lag to frequency
  }

  getState() {
    const { pitch, roll, pitchDeg, rollDeg } = this._cf.getOrientation();
    return {
      pitch,
      roll,
      pitchDeg,
      rollDeg,
      motionVariance: this._motionVariance,
      stepFrequency: this._stepFreq,
      gravityAxis: this._dominantGravityAxis(),
    };
  }

  _dominantGravityAxis() {
    const { pitch, roll } = this._cf.getOrientation();
    const absPitch = Math.abs(pitch);
    const absRoll = Math.abs(roll);

    // Which axis has gravity? z=flat, y=portrait, x=landscape
    if (absPitch < 0.5 && absRoll < 0.5) return 'z'; // flat on table / held normally
    if (absPitch > 1.2) return 'y'; // tilted heavily forward/back
    if (absRoll > 1.2) return 'x'; // tilted sideways (lying down on side)
    return 'z';
  }

  reset() {
    this._cf.reset();
    this._lastT = null;
    this._accelMagBuffer = [];
    this._stepFreq = null;
    this._motionVariance = 0;
  }
}
