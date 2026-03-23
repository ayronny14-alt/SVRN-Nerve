import { KalmanFilter, KalmanFilter1D } from '../../src/math/kalman.js';

describe('KalmanFilter1D', () => {
  test('converges to constant measurement', () => {
    const kf = new KalmanFilter1D({ R: 1, Q: 0.01, x0: 0, P0: 100 });
    for (let i = 0; i < 50; i++) kf.filter(10);
    expect(kf.getState()).toBeCloseTo(10, 1);
  });

  test('tracks noisy sine wave', () => {
    const kf = new KalmanFilter1D({ R: 0.5, Q: 0.1, x0: 0, P0: 1 });
    const lcg = makeLcg(42);
    let maxError = 0;

    for (let i = 0; i < 200; i++) {
      const truth = Math.sin(i * 0.05);
      const noisy = truth + gaussFromLcg(lcg) * 0.3;
      kf.filter(noisy);
      if (i > 30) { // allow convergence
        maxError = Math.max(maxError, Math.abs(kf.getState() - truth));
      }
    }
    expect(maxError).toBeLessThan(1.0);
  });

  test('covariance decreases with measurements', () => {
    const kf = new KalmanFilter1D({ R: 1, Q: 0.001, x0: 0, P0: 100 });
    const p0 = kf.getCovariance();
    for (let i = 0; i < 10; i++) kf.filter(5);
    expect(kf.getCovariance()).toBeLessThan(p0);
  });

  test('handles step change', () => {
    const kf = new KalmanFilter1D({ R: 0.5, Q: 0.5, x0: 0, P0: 1 });
    for (let i = 0; i < 30; i++) kf.filter(0);
    expect(kf.getState()).toBeCloseTo(0, 0);
    for (let i = 0; i < 30; i++) kf.filter(10);
    expect(kf.getState()).toBeCloseTo(10, 0);
  });

  test('high process noise still produces bounded output', () => {
    const kf = new KalmanFilter1D({ R: 1, Q: 100, x0: 0, P0: 1 });
    for (let i = 0; i < 50; i++) kf.filter(5);
    expect(Math.abs(kf.getState())).toBeLessThan(100);
  });
});

describe('KalmanFilter (multidimensional)', () => {
  test('2D constant velocity model tracks position', () => {
    const dt = 0.1;
    const kf = new KalmanFilter({
      stateSize: 2,       // [position, velocity]
      measurementSize: 1, // [position only]
      F: [1, dt, 0, 1],   // state transition: pos += vel*dt
      H: [1, 0],           // observe position only
      Q: [0.01, 0, 0, 0.01],
      R: [1],              // measurement noise
      x0: [0, 0],
      P0: [100, 0, 0, 100],
    });

    // True motion: constant velocity = 5 units/s
    const trueVel = 5;
    const lcg = makeLcg(7);

    for (let i = 0; i < 100; i++) {
      const truePos = trueVel * i * dt;
      const noisyPos = truePos + gaussFromLcg(lcg) * 1.0;

      kf.predict();
      kf.update([noisyPos]);
    }

    const state = kf.getState();
    expect(state[0]).toBeCloseTo(trueVel * 100 * dt, -1); // position ≈ 50
    expect(state[1]).toBeCloseTo(trueVel, 0);              // velocity ≈ 5
  });

  test('3D state works correctly', () => {
    const kf = new KalmanFilter({
      stateSize: 3,
      measurementSize: 3,
      F: [1,0,0, 0,1,0, 0,0,1],
      H: [1,0,0, 0,1,0, 0,0,1],
      Q: [0.01,0,0, 0,0.01,0, 0,0,0.01],
      R: [0.5,0,0, 0,0.5,0, 0,0,0.5],
      x0: [0, 0, 0],
      P0: [10,0,0, 0,10,0, 0,0,10],
    });

    for (let i = 0; i < 50; i++) {
      kf.predict();
      kf.update([1, 2, 3]);
    }

    const state = kf.getState();
    expect(state[0]).toBeCloseTo(1, 0);
    expect(state[1]).toBeCloseTo(2, 0);
    expect(state[2]).toBeCloseTo(3, 0);
  });

  test('predict without update increases covariance', () => {
    const kf = new KalmanFilter({
      stateSize: 1,
      measurementSize: 1,
      F: [1], H: [1], Q: [0.1], R: [1],
      x0: [0], P0: [1],
    });

    const p0 = kf.getCovariance()[0];
    kf.predict();
    expect(kf.getCovariance()[0]).toBeGreaterThan(p0);
  });

  test('update without predict decreases covariance', () => {
    const kf = new KalmanFilter({
      stateSize: 1,
      measurementSize: 1,
      F: [1], H: [1], Q: [0.1], R: [1],
      x0: [0], P0: [100],
    });

    const p0 = kf.getCovariance()[0];
    kf.update([5]);
    expect(kf.getCovariance()[0]).toBeLessThan(p0);
  });
});

// ─── Helpers ──────────────────────────────────────────────────────────
function makeLcg(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function gaussFromLcg(lcg) {
  const u1 = lcg() || 1e-10;
  const u2 = lcg();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
