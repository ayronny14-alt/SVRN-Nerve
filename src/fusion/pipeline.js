// ─── Sensor Fusion Pipeline ──────────────────────────────────────────
// Central orchestrator: register sensors → schedule → fuse → process → emit.
// Runs a fusion loop at configurable rate, feeding all processors.

import { NerveEmitter } from '../events/emitter.js';
import { SensorScheduler } from './scheduler.js';
import { IMUFusion } from './imuFusion.js';
import { SIGNAL_EVENTS } from '../events/signals.js';

export class SensorFusionPipeline extends NerveEmitter {
  /**
   * @param {object} [opts]
   * @param {number} [opts.fusionRateHz=30] - Fusion loop rate
   * @param {number} [opts.minConfidence=0.6] - Min confidence to emit signals
   */
  constructor(opts = {}) {
    super();
    this.fusionRateHz = opts.fusionRateHz ?? 30;
    this.minConfidence = opts.minConfidence ?? 0.6;
    this._scheduler = new SensorScheduler();
    this._imuFusion = new IMUFusion();
    this._processors = [];
    this._sensors = new Map();
    this._unsubscribers = [];
    this._interval = null;
    this._running = false;
    this._lastTick = null;
    this._signals = {};
  }

  registerSensor(provider) {
    this._sensors.set(provider.name, provider);
    const unsub = provider.onData((sample) => this._scheduler.ingest(sample));
    this._unsubscribers.push(unsub);
  }

  registerProcessor(processor) {
    this._processors.push(processor);
  }

  async start() {
    if (this._running) return;
    this._running = true;

    // Start all sensors (error-isolated per sensor)
    const startPromises = [];
    for (const sensor of this._sensors.values()) {
      if (!sensor.running && sensor.available) {
        startPromises.push(
          Promise.resolve().then(() => sensor.start()).catch(err => {
            this.emit(SIGNAL_EVENTS.SENSOR_UNAVAILABLE, { sensor: sensor.name, reason: err?.message || String(err) });
          })
        );
      }
    }
    await Promise.all(startPromises);

    // Start fusion loop
    const intervalMs = 1000 / this.fusionRateHz;
    this._lastTick = _now();
    this._interval = setInterval(() => this._tick(), intervalMs);
  }

  stop() {
    if (!this._running && !this._interval) return; // idempotent
    this._running = false;
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
    for (const sensor of this._sensors.values()) {
      try { if (sensor.running) sensor.stop(); } catch { /* sensor cleanup errors are non-fatal */ }
    }
    for (const unsub of this._unsubscribers) {
      try { unsub(); } catch { /* cleanup errors are non-fatal */ }
    }
    this._unsubscribers = [];
  }

  /** Restart the pipeline (stop then start) */
  async restart() {
    this.stop();
    await this.start();
  }

  /** Execute one fusion tick manually (for synchronous testing) */
  tick() {
    this._tick();
  }

  _tick() {
    const now = _now();
    const dt = this._lastTick ? (now - this._lastTick) / 1000 : 1 / this.fusionRateHz;
    this._lastTick = now;

    // Get latest sensor readings
    const raw = this._scheduler.getAllLatest();

    // IMU fusion
    const accel = raw.accelerometer;
    const gyro = raw.gyroscope;
    let imuState = null;
    if (accel && gyro) {
      imuState = this._imuFusion.update(
        { x: accel.x, y: accel.y, z: accel.z },
        { x: gyro.x, y: gyro.y, z: gyro.z },
        now,
      );
    }

    // Build fused state object
    const fusedState = {
      imu: imuState,
      raw,
      buffers: {
        accelerometer: this._scheduler.getBuffer('accelerometer'),
        gyroscope: this._scheduler.getBuffer('gyroscope'),
        barometer: this._scheduler.getBuffer('barometer'),
        ambientLight: this._scheduler.getBuffer('ambientLight'),
        proximity: this._scheduler.getBuffer('proximity'),
        touch: this._scheduler.getBuffer('touch'),
        microphone: this._scheduler.getBuffer('microphone'),
        magnetometer: this._scheduler.getBuffer('magnetometer'),
        battery: this._scheduler.getBuffer('battery'),
      },
      dt,
      timestamp: now,
    };

    // Run each processor (error-isolated — one failing processor can't kill others)
    for (const processor of this._processors) {
      try {
        const prevSignal = this._signals[processor.name];
        const signal = processor.update(fusedState, dt);
        if (signal && signal.confidence >= this.minConfidence) {
          const event = processor.eventName;
          if (event && this._hasChanged(prevSignal, signal)) {
            this.emit(event, signal);
          }
          this._signals[processor.name] = signal;
        }
      } catch (err) {
        this.emit(SIGNAL_EVENTS.ERROR, { processor: processor.name, error: err });
      }
    }
  }

  _hasChanged(prev, next) {
    if (!prev) return true;
    // Simple shallow diff on key fields
    for (const key of Object.keys(next)) {
      if (key === 'timestamp') continue;
      if (typeof next[key] === 'object') continue;
      if (prev[key] !== next[key]) return true;
    }
    return false;
  }

  getSignals() {
    return { ...this._signals };
  }

  getScheduler() {
    return this._scheduler;
  }

  isRunning() {
    return this._running;
  }
}

function _now() {
  if (typeof performance !== 'undefined' && performance.now) return performance.now();
  const [s, ns] = process.hrtime();
  return s * 1000 + ns / 1e6;
}
