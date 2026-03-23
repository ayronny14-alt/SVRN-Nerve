import { Nerve } from '../../src/index.js';
import { IMUFusion } from '../../src/fusion/imuFusion.js';
import { ContextDetector } from '../../src/processors/ContextDetector.js';
import { EnvironmentMapper } from '../../src/processors/EnvironmentMapper.js';
import { ArousalProxy } from '../../src/processors/ArousalProxy.js';
import {
  SimulatedSensorProvider,
  walkingAccelGenerator, walkingGyroGenerator, walkingBaroGenerator,
  runningAccelGenerator,
  drivingAccelGenerator, drivingBaroGenerator,
  sittingAccelGenerator, stationaryGyroGenerator,
  lyingDownAccelGenerator,
  indoorLightGenerator, outdoorLightGenerator,
  indoorMagGenerator, outdoorMagGenerator,
  floorChangeBaroGenerator,
  makeLcg, gauss,
} from '../../src/sensors/adapters/node/mock.js';

describe('Real-World Scenarios', () => {
  describe('Walking in a building', () => {
    test('detects walking + indoor + floor changes', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      const mapper = new EnvironmentMapper();
      const imu = new IMUFusion();

      const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
      const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
      const baro = new SimulatedSensorProvider('barometer', { generator: floorChangeBaroGenerator, seed: 44, sampleRateHz: 10 });
      const light = new SimulatedSensorProvider('ambientLight', { generator: indoorLightGenerator, seed: 45 });
      const mag = new SimulatedSensorProvider('magnetometer', { generator: indoorMagGenerator, seed: 46 });

      const accelData = accel.generateSync(200);
      const gyroData = gyro.generateSync(200);
      const baroData = baro.generateSync(30);
      const lightData = light.generateSync(50);
      const magData = mag.generateSync(50);

      let contextSignal, envSignal;
      for (let i = 0; i < 200; i++) {
        const a = accelData[i];
        const g = gyroData[i];
        const imuState = imu.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);

        const fusedState = {
          imu: imuState, raw: { accelerometer: a, gyroscope: g },
          buffers: {
            accelerometer: accelData.slice(0, i + 1),
            gyroscope: gyroData.slice(0, i + 1),
            barometer: baroData,
            ambientLight: lightData,
            magnetometer: magData,
            microphone: [], touch: [],
          },
          dt: 1/60, timestamp: a.t,
        };

        contextSignal = detector.update(fusedState, 1/60);
        envSignal = mapper.update(fusedState, 1/60);
      }

      expect(contextSignal.activity).toBe('walking');
      expect(envSignal.location).toBe('indoor');
    });
  });

  describe('Sitting at a desk with high arousal', () => {
    test('detects sitting + high arousal from typing', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      const arousal = new ArousalProxy();
      const imu = new IMUFusion();

      const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
      const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });

      const accelData = accel.generateSync(200);
      const gyroData = gyro.generateSync(200);

      // Generate stressed typing data
      const rng = makeLcg(50);
      const touchData = Array.from({ length: 100 }, (_, i) => ({
        t: i * 16, sensor: 'touch',
        pressure: 0.5 + gauss(rng) * 0.25,
        iki: 150 + gauss(rng) * 70,
      }));

      let contextSignal, arousalSignal;
      for (let i = 0; i < 200; i++) {
        const a = accelData[i];
        const g = gyroData[i];
        const imuState = imu.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);

        const fusedState = {
          imu: imuState, raw: { accelerometer: a },
          buffers: {
            accelerometer: accelData.slice(0, i + 1),
            gyroscope: gyroData.slice(0, i + 1),
            barometer: [],
            touch: i < touchData.length ? touchData.slice(0, i + 1) : touchData,
            ambientLight: [], magnetometer: [], microphone: [],
          },
          dt: 1/60, timestamp: a.t,
        };

        contextSignal = detector.update(fusedState, 1/60);
        arousalSignal = arousal.update(fusedState, 1/60);
      }

      expect(contextSignal.activity).toBe('sitting');
      expect(arousalSignal.arousal).toBeGreaterThan(0);
    });
  });

  describe('Walking outdoors', () => {
    test('detects walking + outdoor', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      const mapper = new EnvironmentMapper();
      const imu = new IMUFusion();

      const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
      const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
      const light = new SimulatedSensorProvider('ambientLight', { generator: outdoorLightGenerator, seed: 44 });
      const mag = new SimulatedSensorProvider('magnetometer', { generator: outdoorMagGenerator, seed: 45 });

      const accelData = accel.generateSync(200);
      const gyroData = gyro.generateSync(200);
      const lightData = light.generateSync(50);
      const magData = mag.generateSync(50);

      let contextSignal, envSignal;
      for (let i = 0; i < 200; i++) {
        const a = accelData[i];
        const g = gyroData[i];
        const imuState = imu.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);

        const fusedState = {
          imu: imuState, raw: {},
          buffers: {
            accelerometer: accelData.slice(0, i + 1),
            gyroscope: gyroData.slice(0, i + 1),
            barometer: [],
            ambientLight: lightData,
            magnetometer: magData,
            microphone: [], touch: [],
          },
          dt: 1/60, timestamp: a.t,
        };

        contextSignal = detector.update(fusedState, 1/60);
        envSignal = mapper.update(fusedState, 1/60);
      }

      expect(contextSignal.activity).toBe('walking');
      expect(envSignal.location).toBe('outdoor');
    });
  });

  describe('Lying in bed', () => {
    test('detects lying down from gravity axis rotation', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      const imu = new IMUFusion();

      const accel = new SimulatedSensorProvider('accelerometer', { generator: lyingDownAccelGenerator, seed: 42 });
      const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });
      const accelData = accel.generateSync(200);
      const gyroData = gyro.generateSync(200);

      let signal;
      for (let i = 0; i < 200; i++) {
        const a = accelData[i];
        const g = gyroData[i];
        const imuState = imu.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);

        signal = detector.update({
          imu: imuState, raw: {},
          buffers: {
            accelerometer: accelData.slice(0, i + 1),
            gyroscope: gyroData.slice(0, i + 1),
            barometer: [],
          },
          dt: 1/60, timestamp: a.t,
        }, 1/60);
      }

      expect(signal.activity).toBe('lying_down');
    });
  });
});
