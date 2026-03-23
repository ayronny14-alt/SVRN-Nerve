import { ComplementaryFilter, removeGravity, magnitude } from '../../src/math/complementaryFilter.js';

describe('ComplementaryFilter', () => {
  test('static device converges to gravity vector', () => {
    const cf = new ComplementaryFilter(0.98);
    // Device flat: accel = (0, 0, 9.81), gyro = (0, 0, 0)
    for (let i = 0; i < 100; i++) {
      cf.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 0.01);
    }
    const { pitch, roll } = cf.getOrientation();
    expect(Math.abs(pitch)).toBeLessThan(0.01);
    expect(Math.abs(roll)).toBeLessThan(0.01);
  });

  test('tilted device reports correct pitch', () => {
    const cf = new ComplementaryFilter(0.02); // trust accel more for static test
    const angle = Math.PI / 6; // 30 degrees
    const accel = { x: 0, y: 9.81 * Math.sin(angle), z: 9.81 * Math.cos(angle) };
    for (let i = 0; i < 50; i++) {
      cf.update(accel, { x: 0, y: 0, z: 0 }, 0.01);
    }
    expect(cf.getOrientation().pitchDeg).toBeCloseTo(30, 0);
  });

  test('gyro rotation is integrated', () => {
    const cf = new ComplementaryFilter(0.98);
    // Start flat
    cf.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 0.01);
    // Rotate around X at 1 rad/s for 0.5s
    for (let i = 0; i < 50; i++) {
      cf.update({ x: 0, y: 0, z: 9.81 }, { x: 1, y: 0, z: 0 }, 0.01);
    }
    // pitch should be approximately 0.5 radians (gyro-dominated since alpha=0.98)
    expect(cf.getOrientation().pitch).toBeCloseTo(0.5, 0);
  });

  test('alpha=1 gives pure gyro integration', () => {
    const cf = new ComplementaryFilter(1.0);
    cf.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 0.01);
    // Rotate pitch at 2 rad/s for 0.25s
    for (let i = 0; i < 25; i++) {
      cf.update({ x: 0, y: 9.81, z: 0 }, { x: 2, y: 0, z: 0 }, 0.01);
    }
    // Pure gyro: pitch ≈ 2 * 0.25 = 0.5 (ignores accel entirely)
    expect(cf.getOrientation().pitch).toBeCloseTo(0.5, 1);
  });

  test('alpha=0 gives pure accel derived orientation', () => {
    const cf = new ComplementaryFilter(0.0);
    cf.update({ x: 0, y: 0, z: 9.81 }, { x: 0, y: 0, z: 0 }, 0.01);
    // Even with gyro saying "rotate a lot", should only follow accel
    for (let i = 0; i < 50; i++) {
      cf.update({ x: 0, y: 0, z: 9.81 }, { x: 10, y: 0, z: 0 }, 0.01);
    }
    // Accel says flat → pitch should be ~0
    expect(Math.abs(cf.getOrientation().pitch)).toBeLessThan(0.05);
  });

  test('reset clears state', () => {
    const cf = new ComplementaryFilter(0.5);
    cf.update({ x: 0, y: 9.81, z: 0 }, { x: 0, y: 0, z: 0 }, 0.01);
    expect(cf.initialized).toBe(true);
    cf.reset();
    expect(cf.initialized).toBe(false);
    expect(cf.pitch).toBe(0);
    expect(cf.roll).toBe(0);
  });
});

describe('removeGravity', () => {
  test('flat device removes Z gravity', () => {
    const linear = removeGravity({ x: 0, y: 0, z: 9.81 }, 0, 0);
    expect(Math.abs(linear.x)).toBeLessThan(0.01);
    expect(Math.abs(linear.y)).toBeLessThan(0.01);
    expect(Math.abs(linear.z)).toBeLessThan(0.01);
  });

  test('accelerating device shows linear accel', () => {
    const linear = removeGravity({ x: 2, y: 0, z: 9.81 }, 0, 0);
    expect(linear.x).toBeCloseTo(2, 1);
    expect(Math.abs(linear.z)).toBeLessThan(0.01);
  });
});

describe('magnitude', () => {
  test('3-4-5 triangle', () => {
    expect(magnitude({ x: 3, y: 4, z: 0 })).toBeCloseTo(5, 5);
  });
  test('unit vector', () => {
    expect(magnitude({ x: 1, y: 0, z: 0 })).toBeCloseTo(1, 5);
  });
  test('gravity', () => {
    expect(magnitude({ x: 0, y: 0, z: 9.81 })).toBeCloseTo(9.81, 2);
  });
});
