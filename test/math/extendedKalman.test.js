import { ExtendedKalmanFilter } from '../../src/math/extendedKalman.js';

describe('ExtendedKalmanFilter', () => {
  test('linear system converges (EKF should reduce to standard KF)', () => {
    // Simple 1D: x_k+1 = x_k, z = x_k
    const ekf = new ExtendedKalmanFilter({
      stateSize: 1,
      measurementSize: 1,
      f: (x) => [x[0]],
      h: (x) => [x[0]],
      F_jacobian: () => [1],
      H_jacobian: () => [1],
      Q: [0.01],
      R: [1],
      x0: [0],
      P0: [100],
    });

    for (let i = 0; i < 50; i++) {
      ekf.predict();
      ekf.update([10]);
    }
    expect(ekf.getState()[0]).toBeCloseTo(10, 0);
  });

  test('nonlinear observation: polar to cartesian', () => {
    // State: [x, y] in cartesian
    // Measurement: [range, bearing] from origin
    // h(x) = [sqrt(x²+y²), atan2(y,x)]
    const trueX = 3, trueY = 4;
    const trueRange = Math.sqrt(trueX ** 2 + trueY ** 2); // 5
    const trueBearing = Math.atan2(trueY, trueX);

    const ekf = new ExtendedKalmanFilter({
      stateSize: 2,
      measurementSize: 2,
      f: (x) => [x[0], x[1]], // stationary
      h: (x) => {
        const r = Math.sqrt(x[0] ** 2 + x[1] ** 2);
        const theta = Math.atan2(x[1], x[0]);
        return [r, theta];
      },
      F_jacobian: () => [1, 0, 0, 1],
      H_jacobian: (x) => {
        const r = Math.sqrt(x[0] ** 2 + x[1] ** 2) || 1e-6;
        return [
          x[0] / r, x[1] / r,
          -x[1] / (r * r), x[0] / (r * r),
        ];
      },
      Q: [0.001, 0, 0, 0.001],
      R: [0.1, 0, 0, 0.01],
      x0: [1, 1],  // bad initial guess
      P0: [100, 0, 0, 100],
    });

    const lcg = makeLcg(42);
    for (let i = 0; i < 100; i++) {
      ekf.predict();
      const noisyRange = trueRange + gaussFromLcg(lcg) * 0.3;
      const noisyBearing = trueBearing + gaussFromLcg(lcg) * 0.05;
      ekf.update([noisyRange, noisyBearing]);
    }

    const state = ekf.getState();
    expect(state[0]).toBeCloseTo(trueX, 0);
    expect(state[1]).toBeCloseTo(trueY, 0);
  });

  test('covariance decreases over repeated measurements', () => {
    const ekf = new ExtendedKalmanFilter({
      stateSize: 1,
      measurementSize: 1,
      f: (x) => [x[0]],
      h: (x) => [x[0]],
      F_jacobian: () => [1],
      H_jacobian: () => [1],
      Q: [0.001],
      R: [1],
      x0: [0],
      P0: [100],
    });

    const p0 = ekf.getCovariance()[0];
    for (let i = 0; i < 20; i++) {
      ekf.predict();
      ekf.update([5]);
    }
    expect(ekf.getCovariance()[0]).toBeLessThan(p0 * 0.01);
  });

  test('2D nonlinear state transition', () => {
    // Simple nonlinear: x1_next = x1 + 0.1*x2, x2_next = x2
    const ekf = new ExtendedKalmanFilter({
      stateSize: 2,
      measurementSize: 1,
      f: (x) => [x[0] + 0.1 * x[1], x[1]],
      h: (x) => [x[0]],
      F_jacobian: (x) => [1, 0.1, 0, 1],
      H_jacobian: () => [1, 0],
      Q: [0.01, 0, 0, 0.01],
      R: [0.5],
      x0: [0, 5],
      P0: [10, 0, 0, 10],
    });

    // After many steps, x1 should grow linearly (pos += 0.1*vel per step)
    for (let i = 0; i < 100; i++) {
      ekf.predict();
      const expectedPos = 5 * 0.1 * (i + 1);
      ekf.update([expectedPos + (Math.random() - 0.5) * 0.5]);
    }

    const state = ekf.getState();
    expect(state[1]).toBeCloseTo(5, 0); // velocity should stay ~5
  });
});

function makeLcg(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}
function gaussFromLcg(lcg) {
  const u1 = lcg() || 1e-10; const u2 = lcg();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
