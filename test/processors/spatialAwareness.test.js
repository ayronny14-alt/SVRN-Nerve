import { SpatialAwareness } from '../../src/processors/SpatialAwareness.js';
import { makeLcg, gauss } from '../../src/sensors/adapters/node/mock.js';

describe('SpatialAwareness', () => {
  let spatial;

  beforeEach(() => {
    spatial = new SpatialAwareness();
  });

  describe('ultrasonic ranging', () => {
    test('calculates correct distance from timing', () => {
      // 10ms round trip = 5ms one-way = 5/1000 * 343 = 1.715m
      const distance = spatial.ultrasonicDistance(0, 10);
      expect(distance).toBeCloseTo(1.715, 2);
    });

    test('zero delay = zero distance', () => {
      expect(spatial.ultrasonicDistance(100, 100)).toBe(0);
    });

    test('long delay = far distance', () => {
      // 100ms round trip = ~17m
      const distance = spatial.ultrasonicDistance(0, 100);
      expect(distance).toBeCloseTo(17.15, 1);
    });
  });

  describe('vibration correlation', () => {
    test('identical signals are co-located', () => {
      const rng = makeLcg(42);
      const signal = Array.from({ length: 100 }, () => gauss(rng));
      const { colocated, correlation } = spatial.vibrationCorrelation(signal, signal);
      expect(colocated).toBe(true);
      expect(correlation).toBeCloseTo(1, 1);
    });

    test('uncorrelated signals are not co-located', () => {
      const rng1 = makeLcg(42);
      const rng2 = makeLcg(999);
      const a = Array.from({ length: 100 }, () => gauss(rng1));
      const b = Array.from({ length: 100 }, () => gauss(rng2));
      const { colocated, correlation } = spatial.vibrationCorrelation(a, b);
      expect(colocated).toBe(false);
      expect(Math.abs(correlation)).toBeLessThan(0.5);
    });

    test('correlated with noise still detects co-location', () => {
      const rng = makeLcg(42);
      const base = Array.from({ length: 100 }, () => gauss(rng));
      const rng2 = makeLcg(99);
      const noisy = base.map(v => v + gauss(rng2) * 0.3);
      const { colocated, correlation } = spatial.vibrationCorrelation(base, noisy);
      expect(colocated).toBe(true);
      expect(correlation).toBeGreaterThan(0.5);
    });

    test('insufficient data returns not co-located', () => {
      const { colocated } = spatial.vibrationCorrelation([1, 2], [1, 2]);
      expect(colocated).toBe(false);
    });
  });

  describe('magnetic correlation', () => {
    test('identical field patterns = same room', () => {
      const rng = makeLcg(42);
      const signal = Array.from({ length: 50 }, () => 40 + gauss(rng) * 0.5);
      const { sameRoom, correlation } = spatial.magneticCorrelation(signal, signal);
      expect(sameRoom).toBe(true);
      expect(correlation).toBeCloseTo(1, 1);
    });

    test('different field patterns = not same room', () => {
      const rng1 = makeLcg(42);
      const rng2 = makeLcg(999);
      const a = Array.from({ length: 50 }, () => 40 + gauss(rng1) * 2);
      const b = Array.from({ length: 50 }, () => 25 + gauss(rng2) * 2);
      const { sameRoom } = spatial.magneticCorrelation(a, b);
      expect(sameRoom).toBe(false);
    });

    test('insufficient data returns not same room', () => {
      const { sameRoom } = spatial.magneticCorrelation([1], [1]);
      expect(sameRoom).toBe(false);
    });
  });

  describe('peer management', () => {
    test('addPeer creates peer entry', () => {
      const channel = { onMessage: () => {}, send: () => {} };
      spatial.addPeer('device-1', channel);
      const signal = spatial.getSignal(Date.now());
      expect(signal.peers).toHaveLength(1);
      expect(signal.peers[0].peerId).toBe('device-1');
    });

    test('removePeer removes entry', () => {
      spatial.addPeer('device-1', { onMessage: () => {}, send: () => {} });
      spatial.removePeer('device-1');
      const signal = spatial.getSignal(Date.now());
      expect(signal.peers).toHaveLength(0);
    });

    test('multiple peers tracked independently', () => {
      spatial.addPeer('device-1', { onMessage: () => {}, send: () => {} });
      spatial.addPeer('device-2', { onMessage: () => {}, send: () => {} });
      const signal = spatial.getSignal(Date.now());
      expect(signal.peers).toHaveLength(2);
    });

    test('signal shape is correct', () => {
      const signal = spatial.getSignal(Date.now());
      expect(signal).toHaveProperty('peers');
      expect(signal).toHaveProperty('confidence');
      expect(signal).toHaveProperty('timestamp');
      expect(Array.isArray(signal.peers)).toBe(true);
    });
  });

  test('reset clears all peers', () => {
    spatial.addPeer('device-1', { onMessage: () => {}, send: () => {} });
    spatial.reset();
    expect(spatial.getSignal(Date.now()).peers).toHaveLength(0);
  });
});
