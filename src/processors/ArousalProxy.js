// ─── Arousal Proxy ───────────────────────────────────────────────────
// Emotional arousal estimation from raw motor signals:
// 1. Touch pressure variance (agitation → varied pressure)
// 2. Scroll velocity jitter (stress → jerky scrolling)
// 3. Typing rhythm irregularity (anxiety → inconsistent keystrokes)
// NOT sentiment analysis. Physics.

import { KalmanFilter1D } from '../math/kalman.js';
import { RollingWindow, cv } from '../math/statistics.js';
import { SIGNAL_EVENTS } from '../events/signals.js';

export class ArousalProxy {
  constructor(opts = {}) {
    this.name = 'arousal';
    this.eventName = SIGNAL_EVENTS.AROUSAL_CHANGE;
    this.windowMs = opts.windowMs ?? 10000;
    this.sampleRateHz = opts.sampleRateHz ?? 60;

    const windowSize = Math.ceil(this.windowMs / 1000 * this.sampleRateHz);

    // Rolling windows for each component
    this._pressureWindow = new RollingWindow(Math.min(windowSize, 600));
    this._scrollWindow = new RollingWindow(Math.min(windowSize, 200));
    this._typingWindow = new RollingWindow(Math.min(windowSize, 200));

    // Kalman-smoothed arousal output
    this._arousalFilter = new KalmanFilter1D({ R: 0.3, Q: 0.03, x0: 0, P0: 1 });
    this._confidence = 0;

    // Component weights
    this._weights = opts.weights ?? { touchPressure: 0.4, scrollVelocity: 0.3, typingRhythm: 0.3 };
  }

  update(fusedState, dt) {
    const { buffers, timestamp } = fusedState;
    const components = this._computeComponents(buffers);

    // Weighted fusion
    const rawArousal =
      components.touchPressure * this._weights.touchPressure +
      components.scrollVelocity * this._weights.scrollVelocity +
      components.typingRhythm * this._weights.typingRhythm;

    // Kalman smooth
    this._arousalFilter.filter(rawArousal);
    const smoothed = Math.max(0, Math.min(1, this._arousalFilter.getState()));

    // Confidence based on data availability
    let dataStreams = 0;
    if (this._pressureWindow.count > 5) dataStreams++;
    if (this._scrollWindow.count > 3) dataStreams++;
    if (this._typingWindow.count > 3) dataStreams++;
    this._confidence = Math.min(1, dataStreams * 0.35);

    return {
      arousal: smoothed,
      confidence: this._confidence,
      components,
      timestamp: timestamp || 0,
    };
  }

  _computeComponents(buffers) {
    const components = { touchPressure: 0, scrollVelocity: 0, typingRhythm: 0 };

    // Touch pressure variance → arousal
    const touchBuf = buffers.touch || [];
    for (const sample of touchBuf) {
      if (sample.pressure !== undefined) {
        this._pressureWindow.push(sample.pressure);
      }
    }
    if (this._pressureWindow.count > 5) {
      // Normalize pressure CV to [0, 1]
      // Calm: CV < 0.1, High arousal: CV > 0.4
      const pressureCV = this._pressureWindow.cv;
      components.touchPressure = Math.min(1, Math.max(0, (pressureCV - 0.05) / 0.45));
    }

    // Scroll velocity jitter → arousal
    // Scroll data comes from touch buffer as velocity
    for (const sample of touchBuf) {
      if (sample.velocityY !== undefined) {
        this._scrollWindow.push(Math.abs(sample.velocityY));
      }
    }
    if (this._scrollWindow.count > 3) {
      // Calm scrolling: CV < 0.2, Jerky: CV > 0.5
      const scrollCV = this._scrollWindow.cv;
      components.scrollVelocity = Math.min(1, Math.max(0, (scrollCV - 0.1) / 0.5));
    }

    // Typing rhythm irregularity → arousal
    for (const sample of touchBuf) {
      if (sample.iki !== undefined) {
        this._typingWindow.push(sample.iki);
      }
    }
    if (this._typingWindow.count > 3) {
      // Consistent typing: CV < 0.15, Irregular: CV > 0.4
      const typingCV = this._typingWindow.cv;
      components.typingRhythm = Math.min(1, Math.max(0, (typingCV - 0.1) / 0.4));
    }

    return components;
  }

  getSignal() {
    return {
      arousal: Math.max(0, Math.min(1, this._arousalFilter.getState())),
      confidence: this._confidence,
      components: { touchPressure: 0, scrollVelocity: 0, typingRhythm: 0 },
      timestamp: 0,
    };
  }

  reset() {
    this._pressureWindow = new RollingWindow(this._pressureWindow.size);
    this._scrollWindow = new RollingWindow(this._scrollWindow.size);
    this._typingWindow = new RollingWindow(this._typingWindow.size);
    this._arousalFilter = new KalmanFilter1D({ R: 0.3, Q: 0.03, x0: 0, P0: 1 });
    this._confidence = 0;
  }
}
