// ─── @svrn/nerve — Universal Sensor Fusion Engine ────────────────────
// Fuses device sensors into high-level contextual signals.

import { SensorFusionPipeline } from './fusion/pipeline.js';
import { SensorRegistry } from './sensors/registry.js';
import { ContextDetector } from './processors/ContextDetector.js';
import { EnvironmentMapper } from './processors/EnvironmentMapper.js';
import { SpatialAwareness } from './processors/SpatialAwareness.js';
import { AttentionEstimator } from './processors/AttentionEstimator.js';
import { ArousalProxy } from './processors/ArousalProxy.js';
import { createDefaultSignals, SIGNAL_EVENTS } from './events/signals.js';

export class Nerve {
  /**
   * @param {object} [opts]
   * @param {boolean} [opts.context=true]     - Enable activity detection
   * @param {boolean} [opts.environment=true]  - Enable environment mapping
   * @param {boolean} [opts.spatial=false]     - Enable spatial awareness (requires peer setup)
   * @param {boolean} [opts.attention=true]    - Enable attention estimation
   * @param {boolean} [opts.arousal=true]      - Enable arousal proxy
   * @param {number}  [opts.updateRateHz=10]   - Max signal emission rate
   * @param {number}  [opts.minConfidence=0.6] - Suppress low-confidence signals
   * @param {string}  [opts.platform='auto']   - 'web' | 'react-native' | 'node' | 'auto'
   */
  constructor(opts = {}) {
    this._opts = {
      context: opts.context !== false,
      environment: opts.environment !== false,
      spatial: opts.spatial === true,
      attention: opts.attention !== false,
      arousal: opts.arousal !== false,
      updateRateHz: opts.updateRateHz ?? 10,
      minConfidence: opts.minConfidence ?? 0.6,
      platform: opts.platform ?? 'auto',
    };

    this._registry = new SensorRegistry(this._opts.platform);
    this._pipeline = new SensorFusionPipeline({
      fusionRateHz: Math.max(this._opts.updateRateHz, 30),
      minConfidence: this._opts.minConfidence,
    });

    this._processors = {};
    this._signals = createDefaultSignals();

    // Register enabled processors
    if (this._opts.context) {
      this._processors.context = new ContextDetector();
      this._pipeline.registerProcessor(this._processors.context);
    }
    if (this._opts.environment) {
      this._processors.environment = new EnvironmentMapper();
      this._pipeline.registerProcessor(this._processors.environment);
    }
    if (this._opts.spatial) {
      this._processors.spatial = new SpatialAwareness();
      this._pipeline.registerProcessor(this._processors.spatial);
    }
    if (this._opts.attention) {
      this._processors.attention = new AttentionEstimator();
      this._pipeline.registerProcessor(this._processors.attention);
    }
    if (this._opts.arousal) {
      this._processors.arousal = new ArousalProxy();
      this._pipeline.registerProcessor(this._processors.arousal);
    }
  }

  async start() {
    // Discover and register sensors
    await this._registry.discover();
    for (const sensor of this._registry.getAll().values()) {
      this._pipeline.registerSensor(sensor);
    }

    // Start pipeline
    await this._pipeline.start();
  }

  stop() {
    this._pipeline.stop();
  }

  on(event, handler) {
    return this._pipeline.on(event, handler);
  }

  off(event, handler) {
    this._pipeline.off(event, handler);
  }

  /** Get a snapshot of all current signals */
  getSignals() {
    return this._pipeline.getSignals();
  }

  /** Get the sensor registry (for registering custom/mock sensors) */
  getRegistry() {
    return this._registry;
  }

  /** Get the fusion pipeline (for advanced use) */
  getPipeline() {
    return this._pipeline;
  }

  /** Check if a specific sensor is available */
  hasSensor(name) {
    return this._registry.has(name);
  }

  /** Get the spatial awareness processor (for peer management) */
  getSpatial() {
    return this._processors.spatial || null;
  }

  isRunning() {
    return this._pipeline.isRunning();
  }

  /** Stop and clean up all resources. */
  destroy() {
    this.stop();
    this._pipeline.removeAllListeners();
    this._registry.stopAll();
  }
}

// ─── Re-exports ──────────────────────────────────────────────────────

export { SensorFusionPipeline } from './fusion/pipeline.js';
export { SensorScheduler } from './fusion/scheduler.js';
export { IMUFusion } from './fusion/imuFusion.js';
export { SensorProvider, SENSOR_TYPES } from './sensors/SensorProvider.js';
export { SensorRegistry } from './sensors/registry.js';
export { SimulatedSensorProvider } from './sensors/adapters/node/mock.js';
export { ContextDetector } from './processors/ContextDetector.js';
export { EnvironmentMapper } from './processors/EnvironmentMapper.js';
export { SpatialAwareness } from './processors/SpatialAwareness.js';
export { AttentionEstimator } from './processors/AttentionEstimator.js';
export { ArousalProxy } from './processors/ArousalProxy.js';
export { KalmanFilter, KalmanFilter1D } from './math/kalman.js';
export { ExtendedKalmanFilter } from './math/extendedKalman.js';
export { ComplementaryFilter, removeGravity, magnitude } from './math/complementaryFilter.js';
export { fft, estimateRT60, autocorrelation, crossCorrelation, bandpassEnergy, windowHann, dominantFrequency } from './math/dsp.js';
export { mean, variance, std, cv, percentile, median, skewness, kurtosis, RollingWindow, computeStats } from './math/statistics.js';
export { NerveEmitter } from './events/emitter.js';
export { SIGNAL_EVENTS, ACTIVITIES, ENVIRONMENTS, ROOM_SIZES, DEFAULT_THRESHOLDS, createDefaultSignals } from './events/signals.js';
