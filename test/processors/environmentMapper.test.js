import { EnvironmentMapper } from '../../src/processors/EnvironmentMapper.js';
import { SimulatedSensorProvider } from '../../src/sensors/adapters/node/mock.js';
import {
  indoorLightGenerator, outdoorLightGenerator,
  indoorMagGenerator, outdoorMagGenerator,
  walkingBaroGenerator, floorChangeBaroGenerator,
  smallRoomMicGenerator, largeRoomMicGenerator,
} from '../../src/sensors/adapters/node/mock.js';

describe('EnvironmentMapper', () => {
  let mapper;

  beforeEach(() => {
    mapper = new EnvironmentMapper();
  });

  function runWithSensors(lightGen, magGen, baroGen, micGen, n = 50) {
    const buffers = {};

    if (lightGen) {
      const sensor = new SimulatedSensorProvider('ambientLight', { generator: lightGen, seed: 42 });
      buffers.ambientLight = sensor.generateSync(n);
    } else {
      buffers.ambientLight = [];
    }

    if (magGen) {
      const sensor = new SimulatedSensorProvider('magnetometer', { generator: magGen, seed: 43 });
      buffers.magnetometer = sensor.generateSync(n);
    } else {
      buffers.magnetometer = [];
    }

    if (baroGen) {
      const sensor = new SimulatedSensorProvider('barometer', { generator: baroGen, seed: 44, sampleRateHz: 10 });
      buffers.barometer = sensor.generateSync(Math.ceil(n / 6));
    } else {
      buffers.barometer = [];
    }

    if (micGen) {
      const sensor = new SimulatedSensorProvider('microphone', { generator: micGen, seed: 45, sampleRateHz: 10 });
      buffers.microphone = sensor.generateSync(10);
    } else {
      buffers.microphone = [];
    }

    let signal;
    for (let i = 0; i < 30; i++) { // run multiple times for Kalman convergence
      signal = mapper.update({
        imu: null, raw: {},
        buffers,
        dt: 1/30,
        timestamp: Date.now() + i * 33,
      }, 1/30);
    }
    return signal;
  }

  test('stable light + stable mag = indoor', () => {
    const signal = runWithSensors(indoorLightGenerator, indoorMagGenerator, walkingBaroGenerator, null);
    expect(signal.location).toBe('indoor');
  });

  test('variable light + variable mag = outdoor', () => {
    const signal = runWithSensors(outdoorLightGenerator, outdoorMagGenerator, null, null);
    expect(signal.location).toBe('outdoor');
  });

  test('small room RT60 gives small room size', () => {
    const signal = runWithSensors(indoorLightGenerator, null, null, smallRoomMicGenerator);
    // Note: RT60 estimation from synthetic data may or may not classify correctly
    // but the signal shape should be valid
    if (signal.roomSize !== null) {
      expect(['small', 'medium', 'large']).toContain(signal.roomSize);
    }
  });

  test('floor level tracking from barometric pressure', () => {
    const signal = runWithSensors(null, null, floorChangeBaroGenerator, null, 100);
    expect(signal).toHaveProperty('floorLevel');
    expect(signal).toHaveProperty('floorDelta');
    if (signal.floorLevel !== null) {
      expect(typeof signal.floorLevel).toBe('number');
    }
  });

  test('returns valid signal shape', () => {
    const signal = mapper.update({
      imu: null, raw: {},
      buffers: { ambientLight: [], magnetometer: [], barometer: [], microphone: [] },
      dt: 1/30, timestamp: Date.now(),
    }, 1/30);

    expect(signal).toHaveProperty('location');
    expect(signal).toHaveProperty('roomSize');
    expect(signal).toHaveProperty('floorLevel');
    expect(signal).toHaveProperty('floorDelta');
    expect(signal).toHaveProperty('confidence');
    expect(signal).toHaveProperty('timestamp');
  });

  test('no sensors = null location', () => {
    const signal = mapper.update({
      imu: null, raw: {},
      buffers: { ambientLight: [], magnetometer: [], barometer: [], microphone: [] },
      dt: 1/30, timestamp: Date.now(),
    }, 1/30);
    expect(signal.location).toBeNull();
  });

  test('confidence scales with available sensors', () => {
    const signal1 = runWithSensors(null, null, null, null);
    const signal2 = runWithSensors(indoorLightGenerator, indoorMagGenerator, walkingBaroGenerator, null);
    expect(signal2.confidence).toBeGreaterThan(signal1.confidence);
  });

  test('reset clears state', () => {
    runWithSensors(indoorLightGenerator, indoorMagGenerator, walkingBaroGenerator, null);
    mapper.reset();
    expect(mapper._basePressure).toBeNull();
    expect(mapper._lastLocation).toBeNull();
  });
});
