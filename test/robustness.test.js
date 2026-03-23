// ─── Robustness Tests ────────────────────────────────────────────────
// Every edge case that could crash in production at enterprise scale.

import { KalmanFilter, KalmanFilter1D } from '../src/math/kalman.js';
import { mean, variance, cv, computeStats, RollingWindow } from '../src/math/statistics.js';
import { fft, autocorrelation, crossCorrelation, estimateRT60 } from '../src/math/dsp.js';
import { ComplementaryFilter } from '../src/math/complementaryFilter.js';
import { IMUFusion } from '../src/fusion/imuFusion.js';
import { SensorFusionPipeline } from '../src/fusion/pipeline.js';
import { NerveEmitter } from '../src/events/emitter.js';
import { ContextDetector } from '../src/processors/ContextDetector.js';
import { AttentionEstimator } from '../src/processors/AttentionEstimator.js';
import { ArousalProxy } from '../src/processors/ArousalProxy.js';
import { EnvironmentMapper } from '../src/processors/EnvironmentMapper.js';
import { SpatialAwareness } from '../src/processors/SpatialAwareness.js';
import { Nerve } from '../src/index.js';
import { SimulatedSensorProvider, sittingAccelGenerator, stationaryGyroGenerator } from '../src/sensors/adapters/node/mock.js';

describe('NaN Resilience', () => {
  test('mean ignores NaN values', () => {
    expect(mean([1, NaN, 3])).toBe(2);
    expect(mean([NaN, NaN])).toBe(0);
  });

  test('RollingWindow rejects NaN', () => {
    const w = new RollingWindow(5);
    w.push(1); w.push(NaN); w.push(3);
    expect(w.count).toBe(2);
    expect(w.mean).toBe(2);
  });

  test('RollingWindow rejects Infinity', () => {
    const w = new RollingWindow(5);
    w.push(1); w.push(Infinity); w.push(3);
    expect(w.count).toBe(2);
  });

  test('KalmanFilter1D.filter ignores NaN measurement', () => {
    const kf = new KalmanFilter1D({ R: 1, Q: 0.1, x0: 5 });
    kf.filter(5); kf.filter(5); // establish state
    const before = kf.getState();
    kf.filter(NaN);
    expect(kf.getState()).toBe(before); // state unchanged
  });

  test('KalmanFilter1D.filter ignores Infinity measurement', () => {
    const kf = new KalmanFilter1D({ R: 1, Q: 0.1, x0: 5 });
    kf.filter(5);
    const before = kf.getState();
    kf.filter(Infinity);
    expect(kf.getState()).toBe(before);
  });

  test('computeStats handles array with NaN', () => {
    const s = computeStats([1, NaN, 3, NaN, 5]);
    expect(s.mean).toBe(3);
    expect(isNaN(s.mean)).toBe(false);
  });

  test('fft handles array with NaN (treats as 0)', () => {
    expect(() => fft([1, NaN, 0, 0])).not.toThrow();
  });

  test('IMUFusion ignores NaN accelerometer data', () => {
    const imu = new IMUFusion();
    imu.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 1000);
    const before = imu.getState();
    imu.update({ x: NaN, y: NaN, z: NaN }, { x: 0, y: 0, z: 0 }, 1016);
    const after = imu.getState();
    expect(after.pitch).toBe(before.pitch); // state unchanged
  });

  test('IMUFusion handles undefined sensor fields', () => {
    const imu = new IMUFusion();
    expect(() => imu.update({ x: 0 }, { y: 0 }, 1000)).not.toThrow();
  });

  test('IMUFusion handles null inputs', () => {
    const imu = new IMUFusion();
    expect(() => imu.update(null, null, 1000)).not.toThrow();
  });
});

describe('Emitter Resilience', () => {
  test('throwing listener doesnt break other listeners', () => {
    const emitter = new NerveEmitter();
    const results = [];
    emitter.on('test', () => { throw new Error('boom'); });
    emitter.on('test', (d) => results.push(d));
    emitter.emit('test', 42);
    expect(results).toEqual([42]);
  });

  test('removing listener during emit is safe', () => {
    const emitter = new NerveEmitter();
    const results = [];
    const unsub = emitter.on('test', (d) => {
      results.push(d);
      unsub();
    });
    emitter.emit('test', 1);
    emitter.emit('test', 2);
    // First emit fires, second doesn't because listener was removed
    expect(results).toEqual([1]);
  });

  test('removeAllListeners is complete', () => {
    const emitter = new NerveEmitter();
    emitter.on('a', () => {});
    emitter.on('b', () => {});
    emitter.removeAllListeners();
    expect(emitter.listenerCount('a')).toBe(0);
    expect(emitter.listenerCount('b')).toBe(0);
  });

  test('emit returns false when no listeners', () => {
    const emitter = new NerveEmitter();
    expect(emitter.emit('nonexistent', {})).toBe(false);
  });
});

describe('Pipeline Resilience', () => {
  test('crashing processor doesnt kill pipeline', () => {
    const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    pipeline.registerSensor(accel);

    // Register a processor that crashes
    const badProcessor = {
      name: 'crasher',
      eventName: 'crash:event',
      update() { throw new Error('processor crash!'); },
    };
    // And a good one after it
    const goodProcessor = new ContextDetector({ holdMs: 0 });

    pipeline.registerProcessor(badProcessor);
    pipeline.registerProcessor(goodProcessor);

    accel.generateSync(100);

    // Should not throw — bad processor error is caught
    expect(() => {
      for (let i = 0; i < 5; i++) pipeline.tick();
    }).not.toThrow();

    // Good processor should still have run
    const signals = pipeline.getSignals();
    expect(signals.context).toBeDefined();
  });

  test('stop is idempotent', () => {
    const pipeline = new SensorFusionPipeline();
    expect(() => {
      pipeline.stop();
      pipeline.stop();
      pipeline.stop();
    }).not.toThrow();
  });

  test('start is idempotent', async () => {
    const pipeline = new SensorFusionPipeline();
    await pipeline.start();
    await pipeline.start(); // second call should be no-op
    expect(pipeline.isRunning()).toBe(true);
    pipeline.stop();
  });

  test('tick before start works', () => {
    const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
    pipeline.registerProcessor(new ContextDetector({ holdMs: 0 }));
    expect(() => pipeline.tick()).not.toThrow();
  });

  test('pipeline emits error for crashing processor', () => {
    const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
    const errors = [];
    pipeline.on('error', (e) => errors.push(e));

    pipeline.registerProcessor({
      name: 'crasher',
      eventName: 'x',
      update() { throw new Error('boom'); },
    });

    pipeline.tick();
    expect(errors.length).toBe(1);
    expect(errors[0].processor).toBe('crasher');
  });
});

describe('Sensor Resilience', () => {
  test('sensor with throwing listener still emits to others', () => {
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    const results = [];
    sensor.onData(() => { throw new Error('bad listener'); });
    sensor.onData((s) => results.push(s));
    sensor.generateSync(3);
    expect(results.length).toBe(3);
  });

  test('destroy cleans up completely', () => {
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    const results = [];
    sensor.onData((s) => results.push(s));
    sensor.generateSync(3);
    sensor.destroy();
    expect(sensor.running).toBe(false);
    expect(sensor._listeners).toHaveLength(0);
  });

  test('unsubscribe function works', () => {
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    const results = [];
    const unsub = sensor.onData((s) => results.push(s));
    sensor.generateSync(2);
    unsub();
    sensor.generateSync(2);
    expect(results.length).toBe(2); // only first 2
  });
});

describe('Processor Resilience', () => {
  function emptyFusedState(overrides = {}) {
    return {
      imu: null, raw: {},
      buffers: {
        accelerometer: [], gyroscope: [], barometer: [],
        ambientLight: [], proximity: [], touch: [],
        microphone: [], magnetometer: [], battery: [],
      },
      dt: 1/60, timestamp: Date.now(),
      ...overrides,
    };
  }

  test('ContextDetector handles all-empty buffers', () => {
    const d = new ContextDetector();
    expect(() => d.update(emptyFusedState(), 1/60)).not.toThrow();
  });

  test('EnvironmentMapper handles all-empty buffers', () => {
    const m = new EnvironmentMapper();
    expect(() => m.update(emptyFusedState(), 1/60)).not.toThrow();
  });

  test('AttentionEstimator handles all-empty buffers', () => {
    const a = new AttentionEstimator();
    expect(() => a.update(emptyFusedState(), 1/60)).not.toThrow();
  });

  test('ArousalProxy handles all-empty buffers', () => {
    const p = new ArousalProxy();
    expect(() => p.update(emptyFusedState(), 1/60)).not.toThrow();
  });

  test('SpatialAwareness handles all-empty buffers', () => {
    const s = new SpatialAwareness();
    expect(() => s.update(emptyFusedState(), 1/60)).not.toThrow();
  });

  test('all processors return valid signal on first call', () => {
    const state = emptyFusedState();

    const ctx = new ContextDetector();
    const ctxSignal = ctx.update(state, 1/60);
    expect(ctxSignal.activity).toBeDefined();
    expect(typeof ctxSignal.confidence).toBe('number');

    const env = new EnvironmentMapper();
    const envSignal = env.update(state, 1/60);
    expect(envSignal).toHaveProperty('location');
    expect(typeof envSignal.confidence).toBe('number');

    const att = new AttentionEstimator();
    const attSignal = att.update(state, 1/60);
    expect(typeof attSignal.attending).toBe('boolean');

    const aro = new ArousalProxy();
    const aroSignal = aro.update(state, 1/60);
    expect(typeof aroSignal.arousal).toBe('number');
    expect(aroSignal.arousal).toBeGreaterThanOrEqual(0);
    expect(aroSignal.arousal).toBeLessThanOrEqual(1);
  });

  test('processors handle rapid reset cycles', () => {
    const d = new ContextDetector();
    const state = emptyFusedState();
    for (let i = 0; i < 100; i++) {
      d.update(state, 1/60);
      if (i % 10 === 0) d.reset();
    }
    expect(() => d.update(state, 1/60)).not.toThrow();
  });
});

describe('Nerve Lifecycle', () => {
  test('create → destroy without start', () => {
    const nerve = new Nerve({ platform: 'node' });
    expect(() => nerve.destroy()).not.toThrow();
  });

  test('double stop is safe', () => {
    const nerve = new Nerve({ platform: 'node' });
    nerve.stop();
    expect(() => nerve.stop()).not.toThrow();
  });

  test('getSignals before start returns empty', () => {
    const nerve = new Nerve({ platform: 'node' });
    const signals = nerve.getSignals();
    expect(signals).toBeDefined();
    expect(typeof signals).toBe('object');
  });

  test('on/off before start is safe', () => {
    const nerve = new Nerve({ platform: 'node' });
    const handler = () => {};
    const unsub = nerve.on('context:change', handler);
    nerve.off('context:change', handler);
    unsub(); // double-remove should be safe
    expect(true).toBe(true);
  });
});

describe('Memory Safety', () => {
  test('scheduler buffer is bounded', () => {
    const pipeline = new SensorFusionPipeline();
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    pipeline.registerSensor(sensor);

    // Generate way more samples than buffer size
    sensor.generateSync(500);
    const buffer = pipeline.getScheduler().getBuffer('accel');
    expect(buffer.length).toBeLessThanOrEqual(100); // default buffer size
  });

  test('RollingWindow memory is bounded', () => {
    const w = new RollingWindow(10);
    for (let i = 0; i < 10000; i++) w.push(i);
    expect(w.count).toBe(10);
    expect(w.toArray().length).toBe(10);
  });
});

describe('Numerical Stability', () => {
  test('Kalman filter stays stable over 100k iterations', () => {
    const kf = new KalmanFilter1D({ R: 1, Q: 0.01, x0: 0 });
    for (let i = 0; i < 100000; i++) kf.filter(5 + Math.sin(i * 0.001) * 0.1);
    const state = kf.getState();
    expect(isFinite(state)).toBe(true);
    expect(Math.abs(state - 5)).toBeLessThan(1);
  });

  test('ComplementaryFilter stays stable over 100k updates', () => {
    const cf = new ComplementaryFilter();
    for (let i = 0; i < 100000; i++) {
      cf.update(
        { x: Math.sin(i * 0.01) * 0.1, y: 0, z: 9.81 },
        { x: 0.01, y: 0, z: 0 },
        0.016
      );
    }
    const { pitch, roll } = cf.getOrientation();
    expect(isFinite(pitch)).toBe(true);
    expect(isFinite(roll)).toBe(true);
  });

  test('autocorrelation of constant signal returns 0 (not NaN)', () => {
    const result = autocorrelation([5, 5, 5, 5, 5], 1);
    expect(result).toBe(0);
    expect(isNaN(result)).toBe(false);
  });

  test('crossCorrelation of constant signals returns 0', () => {
    const result = crossCorrelation([5, 5, 5], [5, 5, 5], 1);
    expect(result.correlation).toBe(0);
  });

  test('cv of constant array returns 0', () => {
    expect(cv([5, 5, 5, 5])).toBe(0);
  });

  test('estimateRT60 of all-zeros returns 0', () => {
    expect(estimateRT60(new Array(100).fill(0), 1000)).toBe(0);
  });
});
