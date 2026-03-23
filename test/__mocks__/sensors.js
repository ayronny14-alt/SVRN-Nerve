// ─── Test Sensor Data Generators ─────────────────────────────────────
// Deterministic, reproducible sensor streams for all test scenarios.
// Uses seeded LCG PRNG (same pattern as @svrnsec/pulse tests).

import {
  SimulatedSensorProvider,
  walkingAccelGenerator, runningAccelGenerator, drivingAccelGenerator,
  sittingAccelGenerator, lyingDownAccelGenerator,
  walkingGyroGenerator, stationaryGyroGenerator,
  walkingBaroGenerator, drivingBaroGenerator, floorChangeBaroGenerator,
  indoorLightGenerator, outdoorLightGenerator,
  screenFacingTouchGenerator, highArousalTouchGenerator, calmTouchGenerator,
  calmScrollGenerator, jerkyScrollGenerator, calmTypingGenerator, stressedTypingGenerator,
  indoorMagGenerator, outdoorMagGenerator,
  proximityNearGenerator, proximityFarGenerator,
  smallRoomMicGenerator, largeRoomMicGenerator,
  makeLcg, gauss,
} from '../../src/sensors/adapters/node/mock.js';

/** Create a complete sensor set for a walking scenario */
export function walkingSensors(seed = 42) {
  return {
    accelerometer: new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed }),
    gyroscope: new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: seed + 1 }),
    barometer: new SimulatedSensorProvider('barometer', { generator: walkingBaroGenerator, seed: seed + 2, sampleRateHz: 10 }),
  };
}

export function runningSensors(seed = 42) {
  return {
    accelerometer: new SimulatedSensorProvider('accelerometer', { generator: runningAccelGenerator, seed }),
    gyroscope: new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: seed + 1 }),
  };
}

export function drivingSensors(seed = 42) {
  return {
    accelerometer: new SimulatedSensorProvider('accelerometer', { generator: drivingAccelGenerator, seed }),
    gyroscope: new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: seed + 1 }),
    barometer: new SimulatedSensorProvider('barometer', { generator: drivingBaroGenerator, seed: seed + 2, sampleRateHz: 10 }),
  };
}

export function sittingSensors(seed = 42) {
  return {
    accelerometer: new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed }),
    gyroscope: new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: seed + 1 }),
    barometer: new SimulatedSensorProvider('barometer', { generator: walkingBaroGenerator, seed: seed + 2, sampleRateHz: 10 }),
  };
}

export function lyingDownSensors(seed = 42) {
  return {
    accelerometer: new SimulatedSensorProvider('accelerometer', { generator: lyingDownAccelGenerator, seed }),
    gyroscope: new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: seed + 1 }),
  };
}

/** Generate N synchronous samples from a sensor set and return buffers */
export function generateBuffers(sensors, n) {
  const buffers = {};
  for (const [name, sensor] of Object.entries(sensors)) {
    buffers[name] = sensor.generateSync(n);
  }
  return buffers;
}

/** Build a fusedState object from sensor buffers (for direct processor testing) */
export function buildFusedState(buffers, imuState = null) {
  const raw = {};
  for (const [name, buf] of Object.entries(buffers)) {
    if (buf.length > 0) raw[name] = buf[buf.length - 1];
  }
  return {
    imu: imuState,
    raw,
    buffers,
    dt: 1 / 60,
    timestamp: Date.now(),
  };
}

export { makeLcg, gauss };
