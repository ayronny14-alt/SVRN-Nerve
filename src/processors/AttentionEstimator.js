// ─── Attention Estimator ─────────────────────────────────────────────
// Is the user actually looking at the screen?
// Fuses: ambient light + proximity + gyroscope orientation + touch patterns.
// Not eye tracking. Physics.

import { KalmanFilter1D } from '../math/kalman.js';
import { SIGNAL_EVENTS } from '../events/signals.js';

export class AttentionEstimator {
  constructor(opts = {}) {
    this.name = 'attention';
    this.eventName = SIGNAL_EVENTS.ATTENTION_CHANGE;
    this.decayMs = opts.decayMs ?? 5000; // attention decays after 5s without interaction

    this._attentionFilter = new KalmanFilter1D({ R: 0.3, Q: 0.08, x0: 0, P0: 1 });
    this._lastTouchTime = 0;
    this._attending = false;
    this._confidence = 0;
    this._lookAwayStart = 0;
  }

  update(fusedState, dt) {
    const { imu, raw, buffers, timestamp } = fusedState;
    const signals = this._extractSignals(imu, raw, buffers, timestamp);
    const rawAttention = this._scoreAttention(signals, timestamp);

    // Kalman smooth
    this._attentionFilter.filter(rawAttention);
    const smoothed = this._attentionFilter.getState();

    const wasAttending = this._attending;
    this._attending = smoothed > 0.5;
    this._confidence = Math.min(1, Math.max(0, Math.abs(smoothed - 0.5) * 2));

    // Track look-away duration
    if (this._attending && !wasAttending) {
      this._lookAwayStart = 0;
    } else if (!this._attending && wasAttending) {
      this._lookAwayStart = timestamp;
    }

    return this.getSignal(timestamp);
  }

  _extractSignals(imu, raw, buffers, timestamp) {
    const signals = {
      screenFacing: false,
      proximityNear: false,
      lightLevel: null,
      lightDrop: false,
      recentTouch: false,
      touchActive: false,
    };

    // Screen facing: device orientation suggests user is looking at screen
    if (imu) {
      const { pitchDeg, rollDeg } = imu;
      // Typical viewing: device tilted 20-70 degrees from horizontal
      signals.screenFacing = Math.abs(pitchDeg) > 15 && Math.abs(pitchDeg) < 75
                          && Math.abs(rollDeg) < 45;
    }

    // Proximity sensor: near = phone against face (calling, pocketed)
    const prox = raw.proximity;
    if (prox) {
      signals.proximityNear = prox.near === true;
    }

    // Ambient light
    const lightBuf = buffers.ambientLight || [];
    if (lightBuf.length >= 2) {
      const latest = lightBuf[lightBuf.length - 1].lux;
      const prev = lightBuf[Math.max(0, lightBuf.length - 5)].lux;
      signals.lightLevel = latest;
      signals.lightDrop = latest < 5; // very dark = pocketed or face-down
    }

    // Touch activity
    const touchBuf = buffers.touch || [];
    if (touchBuf.length > 0) {
      const lastTouch = touchBuf[touchBuf.length - 1];
      this._lastTouchTime = lastTouch.t;
      signals.recentTouch = (timestamp - this._lastTouchTime) < this.decayMs;
      signals.touchActive = (timestamp - this._lastTouchTime) < 1000;
    } else {
      signals.recentTouch = (timestamp - this._lastTouchTime) < this.decayMs;
    }

    return signals;
  }

  _scoreAttention(signals, timestamp) {
    let score = 0;
    let weights = 0;

    // Screen facing is strong signal
    if (signals.screenFacing) {
      score += 0.3;
    }
    weights += 0.3;

    // Proximity near = NOT attending (phone to face or pocketed)
    if (signals.proximityNear) {
      score -= 0.3;
    }
    weights += 0.3;

    // Light drop = pocketed or face-down
    if (signals.lightDrop) {
      score -= 0.2;
    }
    weights += 0.2;

    // Recent touch = engaging with device
    if (signals.touchActive) {
      score += 0.35;
    } else if (signals.recentTouch) {
      // Gradual decay
      const elapsed = timestamp - this._lastTouchTime;
      const decay = Math.max(0, 1 - elapsed / this.decayMs);
      score += 0.2 * decay;
    }
    weights += 0.35;

    return Math.max(0, Math.min(1, 0.5 + score));
  }

  getSignal(timestamp) {
    return {
      attending: this._attending,
      confidence: this._confidence,
      lookAwayDuration: !this._attending && this._lookAwayStart > 0
        ? timestamp - this._lookAwayStart : 0,
      screenFacing: this._attending, // approximate
      timestamp: timestamp || 0,
    };
  }

  reset() {
    this._attentionFilter = new KalmanFilter1D({ R: 0.3, Q: 0.08, x0: 0, P0: 1 });
    this._lastTouchTime = 0;
    this._attending = false;
    this._confidence = 0;
    this._lookAwayStart = 0;
  }
}
