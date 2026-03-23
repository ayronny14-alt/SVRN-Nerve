import { ArousalProxy } from '../../src/processors/ArousalProxy.js';
import { makeLcg, gauss } from '../../src/sensors/adapters/node/mock.js';

describe('ArousalProxy', () => {
  let proxy;

  beforeEach(() => {
    proxy = new ArousalProxy({ windowMs: 5000, sampleRateHz: 60 });
  });

  function feedTouch(proxy, samples, timestamp = Date.now()) {
    let signal;
    for (let i = 0; i < samples.length; i++) {
      signal = proxy.update({
        raw: {}, imu: null,
        buffers: { touch: [samples[i]] },
        dt: 1/60,
        timestamp: timestamp + i * 16,
      }, 1/60);
    }
    return signal;
  }

  test('constant pressure = low arousal', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 100 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      pressure: 0.3 + gauss(rng) * 0.01, // very consistent
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.arousal).toBeLessThan(0.4);
  });

  test('high pressure variance = high arousal', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 100 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      pressure: 0.5 + gauss(rng) * 0.3, // highly variable
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.arousal).toBeGreaterThan(0.2);
  });

  test('smooth scrolling = low scroll arousal component', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 60 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      velocityY: -200 + gauss(rng) * 15, // smooth
      pressure: 0.3,
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.components.scrollVelocity).toBeLessThan(0.4);
  });

  test('jerky scrolling = high scroll arousal component', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 60 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      velocityY: -200 + gauss(rng) * 150, // erratic
      pressure: 0.3,
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.components.scrollVelocity).toBeGreaterThan(0.3);
  });

  test('consistent typing = low typing arousal', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 60 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      iki: 150 + gauss(rng) * 10, // consistent rhythm
      pressure: 0.3,
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.components.typingRhythm).toBeLessThan(0.3);
  });

  test('irregular typing = high typing arousal', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 60 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      iki: 150 + gauss(rng) * 80, // irregular
      pressure: 0.3,
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.components.typingRhythm).toBeGreaterThan(0.3);
  });

  test('combined high signals produce high overall arousal', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 100 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      pressure: 0.5 + gauss(rng) * 0.3,
      velocityY: -200 + gauss(rng) * 150,
      iki: 150 + gauss(rng) * 80,
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.arousal).toBeGreaterThan(0.2);
  });

  test('returns valid signal shape', () => {
    const signal = proxy.update({
      raw: {}, imu: null,
      buffers: { touch: [] },
      dt: 1/60, timestamp: Date.now(),
    }, 1/60);
    expect(signal).toHaveProperty('arousal');
    expect(signal).toHaveProperty('confidence');
    expect(signal).toHaveProperty('components');
    expect(signal.components).toHaveProperty('touchPressure');
    expect(signal.components).toHaveProperty('scrollVelocity');
    expect(signal.components).toHaveProperty('typingRhythm');
  });

  test('arousal bounded [0, 1]', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 100 }, (_, i) => ({
      t: i * 16, sensor: 'touch',
      pressure: gauss(rng) * 10, // extreme values
    }));
    const signal = feedTouch(proxy, samples);
    expect(signal.arousal).toBeGreaterThanOrEqual(0);
    expect(signal.arousal).toBeLessThanOrEqual(1);
  });

  test('confidence increases with more data', () => {
    const signal1 = proxy.update({
      raw: {}, imu: null,
      buffers: { touch: [] },
      dt: 1/60, timestamp: Date.now(),
    }, 1/60);

    const rng = makeLcg(42);
    const samples = Array.from({ length: 50 }, (_, i) => ({
      t: i * 16, sensor: 'touch', pressure: 0.3 + gauss(rng) * 0.1,
    }));
    const signal2 = feedTouch(proxy, samples);

    expect(signal2.confidence).toBeGreaterThan(signal1.confidence);
  });

  test('reset clears state', () => {
    const rng = makeLcg(42);
    const samples = Array.from({ length: 50 }, (_, i) => ({
      t: i * 16, sensor: 'touch', pressure: 0.5 + gauss(rng) * 0.2,
    }));
    feedTouch(proxy, samples);
    proxy.reset();
    expect(proxy._confidence).toBe(0);
  });
});
