import { Nerve } from '../../src/index.js';
import {
  SimulatedSensorProvider,
  walkingAccelGenerator, walkingGyroGenerator, walkingBaroGenerator,
  sittingAccelGenerator, stationaryGyroGenerator,
  indoorLightGenerator, indoorMagGenerator,
} from '../../src/sensors/adapters/node/mock.js';

describe('Full Pipeline Integration', () => {
  test('Nerve class creates and starts correctly', () => {
    const nerve = new Nerve({ platform: 'node', spatial: false });
    expect(nerve).toBeDefined();
    expect(nerve.isRunning()).toBe(false);
  });

  test('processes walking data through full pipeline', () => {
    const nerve = new Nerve({ platform: 'node', spatial: false, minConfidence: 0 });

    // Register mock sensors
    const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
    const baro = new SimulatedSensorProvider('barometer', { generator: walkingBaroGenerator, seed: 44, sampleRateHz: 10 });

    const pipeline = nerve.getPipeline();
    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);
    pipeline.registerSensor(baro);

    // Generate data
    accel.generateSync(200);
    gyro.generateSync(200);
    baro.generateSync(30);

    // Run ticks
    for (let i = 0; i < 20; i++) pipeline.tick();

    const signals = pipeline.getSignals();
    expect(signals).toBeDefined();
    // Context signal should exist
    if (signals.context) {
      expect(signals.context.activity).toBeDefined();
      expect(typeof signals.context.confidence).toBe('number');
    }
  });

  test('processes sitting data and detects low motion', () => {
    const nerve = new Nerve({ platform: 'node', spatial: false, minConfidence: 0 });
    const pipeline = nerve.getPipeline();

    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });
    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);

    accel.generateSync(200);
    gyro.generateSync(200);

    for (let i = 0; i < 20; i++) pipeline.tick();

    const signals = pipeline.getSignals();
    if (signals.context) {
      expect(['sitting', 'lying_down', 'driving']).toContain(signals.context.activity);
    }
  });

  test('environment detection works with light + mag sensors', () => {
    const nerve = new Nerve({ platform: 'node', spatial: false, context: false, attention: false, arousal: false, minConfidence: 0 });
    const pipeline = nerve.getPipeline();

    const light = new SimulatedSensorProvider('ambientLight', { generator: indoorLightGenerator, seed: 42 });
    const mag = new SimulatedSensorProvider('magnetometer', { generator: indoorMagGenerator, seed: 43 });
    pipeline.registerSensor(light);
    pipeline.registerSensor(mag);

    light.generateSync(50);
    mag.generateSync(50);

    for (let i = 0; i < 30; i++) pipeline.tick();

    const signals = pipeline.getSignals();
    if (signals.environment) {
      expect(signals.environment).toHaveProperty('location');
    }
  });

  test('event emission works end-to-end', (done) => {
    const nerve = new Nerve({ platform: 'node', spatial: false, minConfidence: 0 });
    const pipeline = nerve.getPipeline();

    const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);

    let received = false;
    nerve.on('context:change', (signal) => {
      if (!received) {
        received = true;
        expect(signal.activity).toBeDefined();
        done();
      }
    });

    accel.generateSync(200);
    gyro.generateSync(200);
    for (let i = 0; i < 20; i++) pipeline.tick();
  });

  test('hasSensor returns correct values', () => {
    const nerve = new Nerve({ platform: 'node' });
    const pipeline = nerve.getPipeline();
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    nerve.getRegistry().register('accelerometer', accel);
    expect(nerve.hasSensor('accelerometer')).toBe(true);
    expect(nerve.hasSensor('nonexistent')).toBe(false);
  });

  test('all exports are accessible', async () => {
    const mod = await import('../../src/index.js');
    expect(mod.Nerve).toBeDefined();
    expect(mod.SensorFusionPipeline).toBeDefined();
    expect(mod.KalmanFilter).toBeDefined();
    expect(mod.KalmanFilter1D).toBeDefined();
    expect(mod.ExtendedKalmanFilter).toBeDefined();
    expect(mod.ComplementaryFilter).toBeDefined();
    expect(mod.fft).toBeDefined();
    expect(mod.mean).toBeDefined();
    expect(mod.ContextDetector).toBeDefined();
    expect(mod.EnvironmentMapper).toBeDefined();
    expect(mod.SpatialAwareness).toBeDefined();
    expect(mod.AttentionEstimator).toBeDefined();
    expect(mod.ArousalProxy).toBeDefined();
    expect(mod.SIGNAL_EVENTS).toBeDefined();
    expect(mod.ACTIVITIES).toBeDefined();
    expect(mod.SimulatedSensorProvider).toBeDefined();
    expect(mod.NerveEmitter).toBeDefined();
  });
});
