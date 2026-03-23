// ─── Developer Experience Audit ──────────────────────────────────────
// Tests every import path and usage pattern a real developer would try.

describe('DX: Import Paths', () => {
  test('main import gives all key exports', async () => {
    const mod = await import('../src/index.js');
    // Core class
    expect(mod.Nerve).toBeDefined();
    // Processors
    expect(mod.ContextDetector).toBeDefined();
    expect(mod.EnvironmentMapper).toBeDefined();
    expect(mod.SpatialAwareness).toBeDefined();
    expect(mod.AttentionEstimator).toBeDefined();
    expect(mod.ArousalProxy).toBeDefined();
    // Math
    expect(mod.KalmanFilter).toBeDefined();
    expect(mod.KalmanFilter1D).toBeDefined();
    expect(mod.ExtendedKalmanFilter).toBeDefined();
    expect(mod.ComplementaryFilter).toBeDefined();
    expect(mod.fft).toBeDefined();
    expect(mod.mean).toBeDefined();
    expect(mod.computeStats).toBeDefined();
    expect(mod.RollingWindow).toBeDefined();
    // Fusion
    expect(mod.SensorFusionPipeline).toBeDefined();
    expect(mod.IMUFusion).toBeDefined();
    expect(mod.SensorScheduler).toBeDefined();
    // Sensors
    expect(mod.SensorProvider).toBeDefined();
    expect(mod.SensorRegistry).toBeDefined();
    expect(mod.SimulatedSensorProvider).toBeDefined();
    // Events
    expect(mod.NerveEmitter).toBeDefined();
    expect(mod.SIGNAL_EVENTS).toBeDefined();
    expect(mod.ACTIVITIES).toBeDefined();
  });

  test('subpath: @svrn/nerve/context', async () => {
    const { ContextDetector } = await import('../src/processors/ContextDetector.js');
    expect(new ContextDetector()).toBeDefined();
  });

  test('subpath: @svrn/nerve/environment', async () => {
    const { EnvironmentMapper } = await import('../src/processors/EnvironmentMapper.js');
    expect(new EnvironmentMapper()).toBeDefined();
  });

  test('subpath: @svrn/nerve/spatial', async () => {
    const { SpatialAwareness } = await import('../src/processors/SpatialAwareness.js');
    expect(new SpatialAwareness()).toBeDefined();
  });

  test('subpath: @svrn/nerve/attention', async () => {
    const { AttentionEstimator } = await import('../src/processors/AttentionEstimator.js');
    expect(new AttentionEstimator()).toBeDefined();
  });

  test('subpath: @svrn/nerve/arousal', async () => {
    const { ArousalProxy } = await import('../src/processors/ArousalProxy.js');
    expect(new ArousalProxy()).toBeDefined();
  });

  test('subpath: @svrn/nerve/math/kalman', async () => {
    const { KalmanFilter, KalmanFilter1D } = await import('../src/math/kalman.js');
    expect(new KalmanFilter1D()).toBeDefined();
  });

  test('subpath: @svrn/nerve/math/dsp', async () => {
    const mod = await import('../src/math/dsp.js');
    expect(mod.fft).toBeDefined();
    expect(mod.estimateRT60).toBeDefined();
    expect(mod.crossCorrelation).toBeDefined();
  });

  test('subpath: @svrn/nerve/math/statistics', async () => {
    const mod = await import('../src/math/statistics.js');
    expect(mod.mean).toBeDefined();
    expect(mod.computeStats).toBeDefined();
    expect(mod.RollingWindow).toBeDefined();
  });

  test('subpath: @svrn/nerve/fusion', async () => {
    const { SensorFusionPipeline } = await import('../src/fusion/pipeline.js');
    expect(new SensorFusionPipeline()).toBeDefined();
  });

  test('subpath: @svrn/nerve/sensors', async () => {
    const { SensorRegistry } = await import('../src/sensors/registry.js');
    expect(new SensorRegistry('node')).toBeDefined();
  });
});

describe('DX: Quick-Start Patterns', () => {
  test('5-line quick start works', async () => {
    const { Nerve, SimulatedSensorProvider } = await import('../src/index.js');
    const { walkingAccelGenerator, walkingGyroGenerator } = await import('../src/sensors/adapters/node/mock.js');

    const nerve = new Nerve({ platform: 'node', minConfidence: 0 });
    const pipeline = nerve.getPipeline();

    const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);

    accel.generateSync(200);
    gyro.generateSync(200);

    const events = [];
    nerve.on('context:change', (s) => events.push(s));
    for (let i = 0; i < 20; i++) pipeline.tick();

    expect(events.length).toBeGreaterThan(0);
    expect(events[0].activity).toBeDefined();
    expect(events[0].confidence).toBeGreaterThanOrEqual(0);
  });

  test('standalone KalmanFilter1D usage (no Nerve needed)', async () => {
    const { KalmanFilter1D } = await import('../src/math/kalman.js');
    const kf = new KalmanFilter1D({ R: 1, Q: 0.1 });
    const readings = [10.2, 9.8, 10.1, 9.9, 10.0];
    for (const z of readings) kf.filter(z);
    expect(Math.abs(kf.getState() - 10)).toBeLessThan(1);
  });

  test('standalone fft usage (no Nerve needed)', async () => {
    const { fft, dominantFrequency } = await import('../src/math/dsp.js');
    const sampleRate = 100;
    const signal = Array.from({ length: 256 }, (_, i) => Math.sin(2 * Math.PI * 10 * i / sampleRate));
    const { magnitudes, N } = fft(signal);
    const { frequency } = dominantFrequency(magnitudes, sampleRate, N);
    expect(frequency).toBeCloseTo(10, 0);
  });

  test('standalone statistics usage (no Nerve needed)', async () => {
    const { computeStats, RollingWindow } = await import('../src/math/statistics.js');
    const stats = computeStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(stats.mean).toBe(5.5);
    expect(stats.p50).toBe(5.5);
    expect(stats.n).toBe(10);

    const w = new RollingWindow(5);
    [1, 2, 3, 4, 5].forEach(v => w.push(v));
    expect(w.mean).toBe(3);
  });
});

describe('DX: Error Messages & Edge Cases', () => {
  test('Nerve with no sensors doesnt crash', async () => {
    const { Nerve } = await import('../src/index.js');
    const nerve = new Nerve({ platform: 'node' });
    const pipeline = nerve.getPipeline();
    expect(() => pipeline.tick()).not.toThrow();
  });

  test('processor with empty buffers returns safe defaults', async () => {
    const { ContextDetector } = await import('../src/processors/ContextDetector.js');
    const d = new ContextDetector();
    const signal = d.update({
      imu: null, raw: {},
      buffers: { accelerometer: [], gyroscope: [], barometer: [] },
      dt: 0, timestamp: 0,
    }, 0);
    expect(signal.activity).toBe('sitting'); // safe default
    expect(signal.confidence).toBeGreaterThanOrEqual(0);
  });

  test('KalmanFilter1D with default opts works', async () => {
    const { KalmanFilter1D } = await import('../src/math/kalman.js');
    const kf = new KalmanFilter1D();
    expect(() => kf.filter(5)).not.toThrow();
  });

  test('RollingWindow with single push works', async () => {
    const { RollingWindow } = await import('../src/math/statistics.js');
    const w = new RollingWindow(10);
    w.push(42);
    expect(w.mean).toBe(42);
    expect(w.count).toBe(1);
    expect(w.full).toBe(false);
  });

  test('computeStats with single element', async () => {
    const { computeStats } = await import('../src/math/statistics.js');
    const s = computeStats([42]);
    expect(s.mean).toBe(42);
    expect(s.std).toBe(0);
    expect(s.n).toBe(1);
  });

  test('fft with tiny input', async () => {
    const { fft } = await import('../src/math/dsp.js');
    const result = fft([1]);
    expect(result.N).toBe(1);
  });

  test('crossCorrelation with mismatched lengths', async () => {
    const { crossCorrelation } = await import('../src/math/dsp.js');
    const result = crossCorrelation([1, 2, 3], [1, 2, 3, 4, 5], 2);
    expect(result).toHaveProperty('lag');
    expect(result).toHaveProperty('correlation');
  });

  test('SimulatedSensorProvider generateSync returns correct count', async () => {
    const { SimulatedSensorProvider, sittingAccelGenerator } = await import('../src/sensors/adapters/node/mock.js');
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    const samples = sensor.generateSync(50);
    expect(samples).toHaveLength(50);
    expect(samples[0]).toHaveProperty('t');
    expect(samples[0]).toHaveProperty('sensor', 'accel');
    expect(samples[0]).toHaveProperty('x');
    expect(samples[0]).toHaveProperty('y');
    expect(samples[0]).toHaveProperty('z');
  });

  test('NerveEmitter on/off/once work correctly', async () => {
    const { NerveEmitter } = await import('../src/events/emitter.js');
    const emitter = new NerveEmitter();
    const calls = [];
    const handler = (d) => calls.push(d);

    emitter.on('test', handler);
    emitter.emit('test', 1);
    emitter.emit('test', 2);
    emitter.off('test', handler);
    emitter.emit('test', 3);
    expect(calls).toEqual([1, 2]);
  });

  test('NerveEmitter once fires only once', async () => {
    const { NerveEmitter } = await import('../src/events/emitter.js');
    const emitter = new NerveEmitter();
    const calls = [];
    emitter.once('test', (d) => calls.push(d));
    emitter.emit('test', 1);
    emitter.emit('test', 2);
    expect(calls).toEqual([1]);
  });
});

describe('DX: ESM Bundle', () => {
  test('ESM bundle exports match source exports', async () => {
    const src = await import('../src/index.js');
    const bundle = await import('../dist/nerve.esm.js');
    const srcKeys = Object.keys(src).sort();
    const bundleKeys = Object.keys(bundle).sort();
    // Bundle should have at least all source exports
    for (const key of srcKeys) {
      expect(bundleKeys).toContain(key);
    }
  });
});
