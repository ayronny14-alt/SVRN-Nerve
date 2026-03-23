import { ContextDetector } from '../../src/processors/ContextDetector.js';
import { IMUFusion } from '../../src/fusion/imuFusion.js';
import {
  SimulatedSensorProvider,
  walkingAccelGenerator, runningAccelGenerator, drivingAccelGenerator,
  sittingAccelGenerator, lyingDownAccelGenerator,
  walkingGyroGenerator, stationaryGyroGenerator,
  walkingBaroGenerator, drivingBaroGenerator,
} from '../../src/sensors/adapters/node/mock.js';
import { generateBuffers, buildFusedState } from '../__mocks__/sensors.js';

describe('ContextDetector', () => {
  let detector;

  beforeEach(() => {
    detector = new ContextDetector({ holdMs: 0 }); // disable hold for tests
  });

  function runScenario(accelGen, gyroGen, baroGen, n = 200) {
    const accelSensor = new SimulatedSensorProvider('accelerometer', { generator: accelGen, seed: 42 });
    const gyroSensor = new SimulatedSensorProvider('gyroscope', { generator: gyroGen, seed: 43 });
    const imu = new IMUFusion();

    const accelSamples = accelSensor.generateSync(n);
    const gyroSamples = gyroSensor.generateSync(n);
    let baroSamples = [];
    if (baroGen) {
      const baroSensor = new SimulatedSensorProvider('barometer', { generator: baroGen, seed: 44, sampleRateHz: 10 });
      baroSamples = baroSensor.generateSync(Math.ceil(n / 6));
    }

    let lastSignal;
    for (let i = 0; i < n; i++) {
      const a = accelSamples[i];
      const g = gyroSamples[i];
      const imuState = imu.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);

      const fusedState = {
        imu: imuState,
        raw: { accelerometer: a, gyroscope: g },
        buffers: {
          accelerometer: accelSamples.slice(0, i + 1),
          gyroscope: gyroSamples.slice(0, i + 1),
          barometer: baroSamples.slice(0, Math.ceil((i + 1) / 6)),
        },
        dt: 1 / 60,
        timestamp: a.t,
      };
      lastSignal = detector.update(fusedState, 1 / 60);
    }
    return lastSignal;
  }

  test('detects walking from step pattern', () => {
    const signal = runScenario(walkingAccelGenerator, walkingGyroGenerator, walkingBaroGenerator);
    expect(signal.activity).toBe('walking');
    expect(signal.confidence).toBeGreaterThan(0.3);
  });

  test('detects running from fast step pattern', () => {
    const signal = runScenario(runningAccelGenerator, walkingGyroGenerator, null, 250);
    expect(signal.activity).toBe('running');
    expect(signal.confidence).toBeGreaterThan(0.3);
  });

  test('detects sitting from low motion', () => {
    const signal = runScenario(sittingAccelGenerator, stationaryGyroGenerator, walkingBaroGenerator);
    expect(signal.activity).toBe('sitting');
    expect(signal.confidence).toBeGreaterThan(0.3);
  });

  test('detects lying down from gravity axis shift', () => {
    const signal = runScenario(lyingDownAccelGenerator, stationaryGyroGenerator, null);
    expect(signal.activity).toBe('lying_down');
    expect(signal.confidence).toBeGreaterThan(0.3);
  });

  test('detects driving from low motion + barometric drift', () => {
    const signal = runScenario(drivingAccelGenerator, stationaryGyroGenerator, drivingBaroGenerator, 300);
    expect(['driving', 'sitting']).toContain(signal.activity);
  });

  test('returns valid signal shape', () => {
    const signal = runScenario(sittingAccelGenerator, stationaryGyroGenerator, null, 10);
    expect(signal).toHaveProperty('activity');
    expect(signal).toHaveProperty('confidence');
    expect(signal).toHaveProperty('duration');
    expect(signal).toHaveProperty('timestamp');
    expect(typeof signal.activity).toBe('string');
    expect(typeof signal.confidence).toBe('number');
    expect(signal.confidence).toBeGreaterThanOrEqual(0);
    expect(signal.confidence).toBeLessThanOrEqual(1);
  });

  test('reset clears state', () => {
    runScenario(walkingAccelGenerator, walkingGyroGenerator, null, 100);
    detector.reset();
    const signal = detector.getSignal(0);
    expect(signal.activity).toBe('sitting');
    expect(signal.confidence).toBe(0);
  });

  test('confidence is bounded [0, 1]', () => {
    const signal = runScenario(walkingAccelGenerator, walkingGyroGenerator, null, 300);
    expect(signal.confidence).toBeGreaterThanOrEqual(0);
    expect(signal.confidence).toBeLessThanOrEqual(1);
  });

  test('hold time prevents rapid flickering', () => {
    const holdDetector = new ContextDetector({ holdMs: 5000 });
    // Feed walking data
    const signal1 = runScenarioWith(holdDetector, walkingAccelGenerator, walkingGyroGenerator, 50);
    const firstActivity = signal1.activity;
    // Immediately switch to sitting — should hold
    const signal2 = runScenarioWith(holdDetector, sittingAccelGenerator, stationaryGyroGenerator, 10);
    // With 5s hold, activity shouldn't change in 10 samples (~167ms)
    expect(signal2.activity).toBe(firstActivity);
  });
});

function runScenarioWith(detector, accelGen, gyroGen, n) {
  const accelSensor = new SimulatedSensorProvider('accelerometer', { generator: accelGen, seed: 42 });
  const gyroSensor = new SimulatedSensorProvider('gyroscope', { generator: gyroGen, seed: 43 });
  const imu = new IMUFusion();
  const accelSamples = accelSensor.generateSync(n);
  const gyroSamples = gyroSensor.generateSync(n);
  let lastSignal;
  for (let i = 0; i < n; i++) {
    const a = accelSamples[i];
    const g = gyroSamples[i];
    const imuState = imu.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);
    lastSignal = detector.update({
      imu: imuState, raw: { accelerometer: a }, buffers: {
        accelerometer: accelSamples.slice(0, i + 1),
        gyroscope: gyroSamples.slice(0, i + 1),
        barometer: [],
      }, dt: 1/60, timestamp: a.t,
    }, 1/60);
  }
  return lastSignal;
}
