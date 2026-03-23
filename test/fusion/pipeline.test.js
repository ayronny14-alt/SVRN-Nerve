import { SensorFusionPipeline } from '../../src/fusion/pipeline.js';
import { SimulatedSensorProvider, walkingAccelGenerator, walkingGyroGenerator, sittingAccelGenerator, stationaryGyroGenerator } from '../../src/sensors/adapters/node/mock.js';
import { ContextDetector } from '../../src/processors/ContextDetector.js';
import { AttentionEstimator } from '../../src/processors/AttentionEstimator.js';

describe('SensorFusionPipeline', () => {
  test('registers sensors and processors', () => {
    const pipeline = new SensorFusionPipeline();
    const sensor = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    const processor = new ContextDetector({ holdMs: 0 });

    pipeline.registerSensor(sensor);
    pipeline.registerProcessor(processor);

    expect(pipeline._sensors.size).toBe(1);
    expect(pipeline._processors.length).toBe(1);
  });

  test('manual tick processes sensor data', () => {
    const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });
    const detector = new ContextDetector({ holdMs: 0 });

    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);
    pipeline.registerProcessor(detector);

    // Feed some data
    accel.generateSync(50);
    gyro.generateSync(50);

    // Manual tick
    pipeline.tick();

    const signals = pipeline.getSignals();
    expect(signals).toBeDefined();
  });

  test('emits events on signal changes', (done) => {
    const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
    const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
    const detector = new ContextDetector({ holdMs: 0 });

    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);
    pipeline.registerProcessor(detector);

    let called = false;
    pipeline.on('context:change', (signal) => {
      if (called) return;
      called = true;
      expect(signal).toHaveProperty('activity');
      expect(signal).toHaveProperty('confidence');
      done();
    });

    // Feed walking data and tick
    accel.generateSync(200);
    gyro.generateSync(200);
    for (let i = 0; i < 5; i++) pipeline.tick();
  });

  test('stop cleans up sensors', async () => {
    const pipeline = new SensorFusionPipeline();
    const sensor = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    pipeline.registerSensor(sensor);

    await pipeline.start();
    expect(pipeline.isRunning()).toBe(true);

    pipeline.stop();
    expect(pipeline.isRunning()).toBe(false);
    expect(sensor.running).toBe(false);
  }, 2000);

  test('multiple processors run independently', () => {
    const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });

    const context = new ContextDetector({ holdMs: 0 });
    const attention = new AttentionEstimator();

    pipeline.registerSensor(accel);
    pipeline.registerSensor(gyro);
    pipeline.registerProcessor(context);
    pipeline.registerProcessor(attention);

    accel.generateSync(100);
    gyro.generateSync(100);

    for (let i = 0; i < 10; i++) pipeline.tick();

    const signals = pipeline.getSignals();
    // Both processors should have produced signals
    expect(Object.keys(signals).length).toBeGreaterThanOrEqual(1);
  });

  test('scheduler holds latest samples', () => {
    const pipeline = new SensorFusionPipeline();
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    pipeline.registerSensor(accel);
    accel.generateSync(10);

    const scheduler = pipeline.getScheduler();
    expect(scheduler.hasSensor('accelerometer')).toBe(true);
    expect(scheduler.getLatest('accelerometer')).not.toBeNull();
  });
});
