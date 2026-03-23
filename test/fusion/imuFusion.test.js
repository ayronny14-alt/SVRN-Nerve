import { IMUFusion } from '../../src/fusion/imuFusion.js';
import { SimulatedSensorProvider, walkingAccelGenerator, walkingGyroGenerator, sittingAccelGenerator, stationaryGyroGenerator } from '../../src/sensors/adapters/node/mock.js';

describe('IMUFusion', () => {
  let fusion;

  beforeEach(() => {
    fusion = new IMUFusion();
  });

  test('static device reports near-zero motion variance', () => {
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });
    const accelSamples = accel.generateSync(120);
    const gyroSamples = gyro.generateSync(120);

    let state;
    for (let i = 0; i < 120; i++) {
      const a = accelSamples[i];
      const g = gyroSamples[i];
      state = fusion.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);
    }
    expect(state.motionVariance).toBeLessThan(0.05);
  });

  test('walking shows periodic step frequency', () => {
    const accel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
    const accelSamples = accel.generateSync(200);
    const gyroSamples = gyro.generateSync(200);

    let state;
    for (let i = 0; i < 200; i++) {
      const a = accelSamples[i];
      const g = gyroSamples[i];
      state = fusion.update({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }, a.t);
    }

    expect(state.stepFrequency).not.toBeNull();
    expect(state.stepFrequency).toBeGreaterThan(1);
    expect(state.stepFrequency).toBeLessThan(4);
  });

  test('walking has higher motion variance than sitting', () => {
    const walkFusion = new IMUFusion();
    const sitFusion = new IMUFusion();

    const walkAccel = new SimulatedSensorProvider('accelerometer', { generator: walkingAccelGenerator, seed: 42 });
    const walkGyro = new SimulatedSensorProvider('gyroscope', { generator: walkingGyroGenerator, seed: 43 });
    const sitAccel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 44 });
    const sitGyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 45 });

    const wa = walkAccel.generateSync(150);
    const wg = walkGyro.generateSync(150);
    const sa = sitAccel.generateSync(150);
    const sg = sitGyro.generateSync(150);

    let walkState, sitState;
    for (let i = 0; i < 150; i++) {
      walkState = walkFusion.update({ x: wa[i].x, y: wa[i].y, z: wa[i].z }, { x: wg[i].x, y: wg[i].y, z: wg[i].z }, wa[i].t);
      sitState = sitFusion.update({ x: sa[i].x, y: sa[i].y, z: sa[i].z }, { x: sg[i].x, y: sg[i].y, z: sg[i].z }, sa[i].t);
    }

    expect(walkState.motionVariance).toBeGreaterThan(sitState.motionVariance);
  });

  test('gravity axis is z for flat device', () => {
    const accel = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    const gyro = new SimulatedSensorProvider('gyroscope', { generator: stationaryGyroGenerator, seed: 43 });
    const a = accel.generateSync(60);
    const g = gyro.generateSync(60);

    let state;
    for (let i = 0; i < 60; i++) {
      state = fusion.update({ x: a[i].x, y: a[i].y, z: a[i].z }, { x: g[i].x, y: g[i].y, z: g[i].z }, a[i].t);
    }
    expect(state.gravityAxis).toBe('z');
  });

  test('returns valid state shape', () => {
    const state = fusion.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 1000);
    expect(state).toHaveProperty('pitch');
    expect(state).toHaveProperty('roll');
    expect(state).toHaveProperty('pitchDeg');
    expect(state).toHaveProperty('rollDeg');
    expect(state).toHaveProperty('motionVariance');
    expect(state).toHaveProperty('stepFrequency');
    expect(state).toHaveProperty('gravityAxis');
  });

  test('reset clears all state', () => {
    fusion.update({ x: 0, y: 9.81, z: 0 }, { x: 1, y: 0, z: 0 }, 1000);
    fusion.reset();
    expect(fusion._accelMagBuffer).toHaveLength(0);
    expect(fusion._stepFreq).toBeNull();
    expect(fusion._motionVariance).toBe(0);
  });

  test('handles bad timestamps gracefully', () => {
    fusion.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 1000);
    // Same timestamp (dt=0)
    const state = fusion.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 1000);
    expect(state).toBeDefined();
  });
});
