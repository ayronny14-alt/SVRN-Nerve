import { SensorFusionPipeline } from '../../src/fusion/pipeline.js';
import { ContextDetector } from '../../src/processors/ContextDetector.js';
import { ArousalProxy } from '../../src/processors/ArousalProxy.js';
import { KalmanFilter, KalmanFilter1D } from '../../src/math/kalman.js';
import { fft } from '../../src/math/dsp.js';
import { SimulatedSensorProvider, sittingAccelGenerator, stationaryGyroGenerator, makeLcg, gauss } from '../../src/sensors/adapters/node/mock.js';

describe('Stress Tests', () => {
  describe('sensor dropout', () => {
    test('pipeline continues with only accelerometer (no gyro)', () => {
      const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
      const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
      const detector = new ContextDetector({ holdMs: 0 });

      pipeline.registerSensor(accel);
      pipeline.registerProcessor(detector);

      accel.generateSync(100);
      expect(() => {
        for (let i = 0; i < 10; i++) pipeline.tick();
      }).not.toThrow();
    });

    test('pipeline handles no sensor data gracefully', () => {
      const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
      const detector = new ContextDetector({ holdMs: 0 });
      pipeline.registerProcessor(detector);

      expect(() => {
        for (let i = 0; i < 10; i++) pipeline.tick();
      }).not.toThrow();
    });
  });

  describe('extremely noisy data', () => {
    test('Kalman filter dampens extreme noise', () => {
      const kf = new KalmanFilter1D({ R: 1, Q: 0.01, x0: 0, P0: 1 });
      const rng = makeLcg(42);

      for (let i = 0; i < 100; i++) {
        kf.filter(5 + gauss(rng) * 50); // 10x normal noise
      }
      // Should still converge near 5
      expect(Math.abs(kf.getState() - 5)).toBeLessThan(20);
    });

    test('context detector handles extreme accelerometer values', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      const rng = makeLcg(42);

      const extremeAccel = (t, dt, r) => ({
        x: gauss(r) * 100,
        y: gauss(r) * 100,
        z: gauss(r) * 100,
      });

      const sensor = new SimulatedSensorProvider('accelerometer', { generator: extremeAccel, seed: 42 });
      const data = sensor.generateSync(100);

      expect(() => {
        for (let i = 0; i < 100; i++) {
          detector.update({
            imu: null, raw: {},
            buffers: { accelerometer: data.slice(0, i + 1), gyroscope: [], barometer: [] },
            dt: 1/60, timestamp: data[i].t,
          }, 1/60);
        }
      }).not.toThrow();
    });
  });

  describe('performance', () => {
    test('KalmanFilter1D 10000 updates under 50ms', () => {
      const kf = new KalmanFilter1D({ R: 1, Q: 0.01, x0: 0, P0: 1 });
      const start = performance.now();
      for (let i = 0; i < 10000; i++) kf.filter(Math.random());
      const elapsed = performance.now() - start;
      expect(elapsed).toBeLessThan(50);
    });

    test('6D Kalman filter update under 1ms', () => {
      const kf = new KalmanFilter({
        stateSize: 6, measurementSize: 6,
        F: Array(36).fill(0).map((_, i) => i % 7 === 0 ? 1 : 0),
        H: Array(36).fill(0).map((_, i) => i % 7 === 0 ? 1 : 0),
        Q: Array(36).fill(0).map((_, i) => i % 7 === 0 ? 0.01 : 0),
        R: Array(36).fill(0).map((_, i) => i % 7 === 0 ? 1 : 0),
      });

      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        kf.predict();
        kf.update([1, 2, 3, 4, 5, 6]);
      }
      const elapsed = performance.now() - start;
      expect(elapsed / 1000).toBeLessThan(1); // <1ms per update
    });

    test('FFT 1024 samples under 10ms', () => {
      const signal = Array.from({ length: 1024 }, () => Math.random());
      const start = performance.now();
      for (let i = 0; i < 100; i++) fft(signal);
      const elapsed = performance.now() - start;
      expect(elapsed / 100).toBeLessThan(10);
    });

    test('full pipeline tick under 5ms', () => {
      const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
      const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
      const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });
      const detector = new ContextDetector({ holdMs: 0 });

      pipeline.registerSensor(accel);
      pipeline.registerSensor(gyro);
      pipeline.registerProcessor(detector);

      accel.generateSync(200);
      gyro.generateSync(200);

      // Warm up
      for (let i = 0; i < 5; i++) pipeline.tick();

      const start = performance.now();
      for (let i = 0; i < 100; i++) pipeline.tick();
      const elapsed = performance.now() - start;
      expect(elapsed / 100).toBeLessThan(5);
    });
  });

  describe('edge cases', () => {
    test('empty arrays handled gracefully throughout', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      expect(() => {
        detector.update({
          imu: null, raw: {},
          buffers: { accelerometer: [], gyroscope: [], barometer: [] },
          dt: 0, timestamp: 0,
        }, 0);
      }).not.toThrow();
    });

    test('NaN in sensor data does not crash', () => {
      const detector = new ContextDetector({ holdMs: 0 });
      const nanData = [{ t: 0, sensor: 'accelerometer', x: NaN, y: NaN, z: NaN }];
      expect(() => {
        detector.update({
          imu: null, raw: {},
          buffers: { accelerometer: nanData, gyroscope: [], barometer: [] },
          dt: 1/60, timestamp: 0,
        }, 1/60);
      }).not.toThrow();
    });

    test('very high sample rate does not cause memory issues', () => {
      const pipeline = new SensorFusionPipeline({ minConfidence: 0 });
      const accel = new SimulatedSensorProvider('accelerometer', {
        generator: sittingAccelGenerator, seed: 42, sampleRateHz: 1000,
      });
      pipeline.registerSensor(accel);
      accel.generateSync(5000);

      expect(() => {
        for (let i = 0; i < 10; i++) pipeline.tick();
      }).not.toThrow();
    });
  });
});
