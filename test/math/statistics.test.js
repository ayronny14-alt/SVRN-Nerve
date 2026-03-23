import {
  mean, variance, std, cv, percentile, median, skewness, kurtosis,
  autocorrelation, RollingWindow, computeStats,
} from '../../src/math/statistics.js';

describe('statistics', () => {
  describe('mean', () => {
    test('computes arithmetic mean', () => {
      expect(mean([1, 2, 3, 4, 5])).toBe(3);
    });
    test('single element', () => {
      expect(mean([42])).toBe(42);
    });
    test('empty array returns 0', () => {
      expect(mean([])).toBe(0);
    });
    test('negative numbers', () => {
      expect(mean([-2, -1, 0, 1, 2])).toBe(0);
    });
  });

  describe('variance', () => {
    test('sample variance of known data', () => {
      // [2, 4, 4, 4, 5, 5, 7, 9] → mean=5, variance=4.571...
      const data = [2, 4, 4, 4, 5, 5, 7, 9];
      expect(variance(data)).toBeCloseTo(4.5714, 3);
    });
    test('constant array has zero variance', () => {
      expect(variance([5, 5, 5, 5])).toBe(0);
    });
    test('single element returns 0', () => {
      expect(variance([1])).toBe(0);
    });
    test('accepts pre-computed mean', () => {
      expect(variance([1, 3], 2)).toBeCloseTo(2, 5);
    });
  });

  describe('std', () => {
    test('standard deviation of known data', () => {
      expect(std([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(Math.sqrt(4.5714), 2);
    });
  });

  describe('cv', () => {
    test('coefficient of variation', () => {
      // mean=5, std≈2.138 → cv≈0.428
      expect(cv([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(0.428, 2);
    });
    test('zero mean returns 0', () => {
      expect(cv([-1, 0, 1])).toBe(0);
    });
  });

  describe('percentile', () => {
    test('p50 is median', () => {
      expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3);
    });
    test('p0 is minimum', () => {
      expect(percentile([3, 1, 2], 0)).toBe(1);
    });
    test('p100 is maximum', () => {
      expect(percentile([3, 1, 2], 100)).toBe(3);
    });
    test('interpolates correctly', () => {
      expect(percentile([1, 2, 3, 4], 25)).toBeCloseTo(1.75, 5);
    });
    test('p95 on larger array', () => {
      const arr = Array.from({ length: 100 }, (_, i) => i + 1);
      expect(percentile(arr, 95)).toBeCloseTo(95.05, 1);
    });
  });

  describe('median', () => {
    test('odd-length array', () => {
      expect(median([3, 1, 2])).toBe(2);
    });
    test('even-length array', () => {
      expect(median([1, 2, 3, 4])).toBe(2.5);
    });
  });

  describe('skewness', () => {
    test('symmetric distribution has ~0 skew', () => {
      const data = [-3, -2, -1, 0, 1, 2, 3];
      expect(Math.abs(skewness(data))).toBeLessThan(0.01);
    });
    test('right-skewed data has positive skew', () => {
      const data = [1, 1, 1, 2, 2, 3, 10, 20];
      expect(skewness(data)).toBeGreaterThan(0);
    });
    test('insufficient data returns 0', () => {
      expect(skewness([1, 2])).toBe(0);
    });
  });

  describe('kurtosis', () => {
    test('normal-ish distribution has near-zero excess kurtosis', () => {
      // Use a large set with roughly normal shape
      const lcg = makeLcg(42);
      const data = Array.from({ length: 10000 }, () => gaussFromLcg(lcg));
      expect(Math.abs(kurtosis(data))).toBeLessThan(0.3);
    });
    test('heavy-tailed data has positive kurtosis', () => {
      const data = [0, 0, 0, 0, 0, 0, 0, 0, 10, -10];
      expect(kurtosis(data)).toBeGreaterThan(0);
    });
    test('insufficient data returns 0', () => {
      expect(kurtosis([1, 2, 3])).toBe(0);
    });
  });

  describe('autocorrelation', () => {
    test('periodic signal has high AC at period', () => {
      const period = 10;
      const data = Array.from({ length: 200 }, (_, i) => Math.sin(2 * Math.PI * i / period));
      expect(autocorrelation(data, period)).toBeGreaterThan(0.9);
    });
    test('random signal has low AC', () => {
      const lcg = makeLcg(99);
      const data = Array.from({ length: 500 }, () => lcg());
      expect(Math.abs(autocorrelation(data, 1))).toBeLessThan(0.15);
    });
    test('lag >= length returns 0', () => {
      expect(autocorrelation([1, 2, 3], 3)).toBe(0);
    });
    test('lag 0 or negative returns 0', () => {
      expect(autocorrelation([1, 2, 3], 0)).toBe(0);
    });
  });

  describe('RollingWindow', () => {
    test('tracks mean correctly', () => {
      const w = new RollingWindow(3);
      w.push(1); w.push(2); w.push(3);
      expect(w.mean).toBeCloseTo(2, 5);
    });
    test('evicts oldest on overflow', () => {
      const w = new RollingWindow(3);
      w.push(1); w.push(2); w.push(3); w.push(10);
      expect(w.mean).toBeCloseTo(5, 5); // (2+3+10)/3
    });
    test('variance tracks correctly', () => {
      const w = new RollingWindow(4);
      [2, 4, 4, 4].forEach(v => w.push(v));
      expect(w.variance).toBeGreaterThan(0);
    });
    test('full flag works', () => {
      const w = new RollingWindow(3);
      expect(w.full).toBe(false);
      w.push(1); w.push(2);
      expect(w.full).toBe(false);
      w.push(3);
      expect(w.full).toBe(true);
    });
    test('toArray returns ordered values', () => {
      const w = new RollingWindow(3);
      w.push(1); w.push(2); w.push(3); w.push(4);
      expect(w.toArray()).toEqual([2, 3, 4]);
    });
  });

  describe('computeStats', () => {
    test('returns full stats object', () => {
      const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const s = computeStats(data);
      expect(s.mean).toBeCloseTo(5.5, 5);
      expect(s.n).toBe(10);
      expect(s.min).toBe(1);
      expect(s.max).toBe(10);
      expect(s.p50).toBeCloseTo(5.5, 5);
      expect(s.std).toBeGreaterThan(0);
      expect(s.cv).toBeGreaterThan(0);
    });
    test('empty array returns zeros', () => {
      const s = computeStats([]);
      expect(s.mean).toBe(0);
      expect(s.n).toBe(0);
    });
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
