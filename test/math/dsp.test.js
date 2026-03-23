import {
  fft, estimateRT60, autocorrelation, autocorrelationArray,
  bandpassEnergy, windowHann, dominantFrequency, crossCorrelation,
} from '../../src/math/dsp.js';

describe('fft', () => {
  test('single frequency sine wave has peak at correct bin', () => {
    const sampleRate = 256;
    const freq = 32; // Hz
    const signal = Array.from({ length: sampleRate }, (_, i) =>
      Math.sin(2 * Math.PI * freq * i / sampleRate)
    );
    const { magnitudes, N } = fft(signal);

    // Peak should be at bin = freq * N / sampleRate = 32
    const peakBin = freq * N / sampleRate;
    let maxIdx = 0, maxVal = 0;
    for (let i = 1; i < magnitudes.length; i++) {
      if (magnitudes[i] > maxVal) { maxVal = magnitudes[i]; maxIdx = i; }
    }
    expect(maxIdx).toBe(peakBin);
  });

  test('DC signal has energy only at bin 0', () => {
    const signal = Array.from({ length: 64 }, () => 5);
    const { magnitudes } = fft(signal);
    expect(magnitudes[0]).toBeGreaterThan(0);
    for (let i = 1; i < magnitudes.length; i++) {
      expect(magnitudes[i]).toBeLessThan(0.01);
    }
  });

  test('two-frequency signal has two peaks', () => {
    const N = 512;
    const f1 = 20, f2 = 60;
    const signal = Array.from({ length: N }, (_, i) =>
      Math.sin(2 * Math.PI * f1 * i / N) + Math.sin(2 * Math.PI * f2 * i / N)
    );
    const result = fft(signal);

    const peak1 = result.magnitudes[f1];
    const peak2 = result.magnitudes[f2];
    expect(peak1).toBeGreaterThan(0.3);
    expect(peak2).toBeGreaterThan(0.3);
  });

  test('zero signal returns zero magnitudes', () => {
    const { magnitudes } = fft([0, 0, 0, 0]);
    for (let i = 0; i < magnitudes.length; i++) {
      expect(magnitudes[i]).toBe(0);
    }
  });

  test('handles non-power-of-2 input (zero-pads)', () => {
    const signal = [1, 2, 3, 4, 5]; // length 5 → padded to 8
    const { N } = fft(signal);
    expect(N).toBe(8);
  });
});

describe('estimateRT60', () => {
  test('exponential decay gives correct RT60', () => {
    const sampleRate = 1000;
    const rt60True = 0.5; // 500ms
    const decayRate = -60 / rt60True; // dB/s → linear decay
    const signal = Array.from({ length: 1000 }, (_, i) => {
      const t = i / sampleRate;
      return Math.exp((decayRate / 20) * Math.log(10) * t); // from dB to linear
    });
    const rt60 = estimateRT60(signal, sampleRate);
    expect(rt60).toBeGreaterThan(0.3);
    expect(rt60).toBeLessThan(0.8);
  });

  test('zero signal returns 0', () => {
    expect(estimateRT60(Array(100).fill(0), 1000)).toBe(0);
  });

  test('too short returns 0', () => {
    expect(estimateRT60([1, 0.5, 0.1], 1000)).toBe(0);
  });

  test('non-decaying signal returns 0', () => {
    const constant = Array.from({ length: 500 }, () => 1);
    expect(estimateRT60(constant, 1000)).toBe(0);
  });
});

describe('autocorrelation', () => {
  test('sinusoid peaks at its period', () => {
    const period = 20;
    const signal = Array.from({ length: 400 }, (_, i) =>
      Math.sin(2 * Math.PI * i / period)
    );
    expect(autocorrelation(signal, period)).toBeGreaterThan(0.9);
    expect(autocorrelation(signal, period / 2)).toBeLessThan(-0.8); // anti-correlated at half period
  });

  test('white noise has near-zero AC', () => {
    const lcg = makeLcg(55);
    const noise = Array.from({ length: 1000 }, () => lcg() - 0.5);
    expect(Math.abs(autocorrelation(noise, 1))).toBeLessThan(0.1);
    expect(Math.abs(autocorrelation(noise, 10))).toBeLessThan(0.1);
  });
});

describe('autocorrelationArray', () => {
  test('lag-0 is always 1', () => {
    const result = autocorrelationArray([1, 2, 3, 4, 5], 3);
    expect(result[0]).toBe(1);
    expect(result.length).toBe(4);
  });
});

describe('bandpassEnergy', () => {
  test('energy concentrated in expected band', () => {
    const N = 256;
    const freq = 50;
    const signal = Array.from({ length: N }, (_, i) =>
      Math.sin(2 * Math.PI * freq * i / N)
    );
    const { magnitudes } = fft(signal);

    const inBand = bandpassEnergy(magnitudes, 40, 60, N, N);
    const outBand = bandpassEnergy(magnitudes, 100, 120, N, N);
    expect(inBand).toBeGreaterThan(outBand * 100);
  });
});

describe('windowHann', () => {
  test('endpoints are zero', () => {
    const w = windowHann([1, 1, 1, 1, 1]);
    expect(w[0]).toBeCloseTo(0, 5);
    expect(w[4]).toBeCloseTo(0, 5);
  });
  test('midpoint is unchanged', () => {
    const w = windowHann([1, 1, 1, 1, 1]);
    expect(w[2]).toBeCloseTo(1, 5);
  });
  test('preserves signal shape', () => {
    const signal = [0, 1, 2, 1, 0];
    const w = windowHann(signal);
    // Middle value should be close to 2
    expect(w[2]).toBeCloseTo(2, 5);
  });
});

describe('dominantFrequency', () => {
  test('finds peak frequency of single tone', () => {
    const N = 512;
    const freq = 100;
    const signal = Array.from({ length: N }, (_, i) =>
      Math.sin(2 * Math.PI * freq * i / N)
    );
    const { magnitudes } = fft(signal);
    const { frequency } = dominantFrequency(magnitudes, N, N);
    expect(frequency).toBeCloseTo(freq, 0);
  });

  test('respects frequency range bounds', () => {
    const N = 256;
    const signal = Array.from({ length: N }, (_, i) =>
      Math.sin(2 * Math.PI * 10 * i / N) + 2 * Math.sin(2 * Math.PI * 100 * i / N)
    );
    const { magnitudes } = fft(signal);
    const { frequency } = dominantFrequency(magnitudes, N, N, 5, 50);
    expect(frequency).toBeCloseTo(10, 0); // only looks in 5-50 Hz range
  });
});

describe('crossCorrelation', () => {
  test('identical signals have peak at lag 0', () => {
    const signal = [1, 2, 3, 4, 5, 4, 3, 2, 1];
    const { lag, correlation } = crossCorrelation(signal, signal, 5);
    expect(lag).toBe(0);
    expect(correlation).toBeCloseTo(1, 2);
  });

  test('shifted signal detected at correct lag', () => {
    const a = [0, 0, 1, 2, 3, 2, 1, 0, 0, 0, 0, 0];
    const b = [0, 0, 0, 0, 1, 2, 3, 2, 1, 0, 0, 0];
    const { lag } = crossCorrelation(a, b, 5);
    expect(lag).toBe(2); // b is shifted right by 2, so positive lag aligns a→b
  });

  test('uncorrelated signals have low correlation', () => {
    const lcg = makeLcg(123);
    const a = Array.from({ length: 100 }, () => lcg());
    const lcg2 = makeLcg(456);
    const b = Array.from({ length: 100 }, () => lcg2());
    const { correlation } = crossCorrelation(a, b, 10);
    expect(Math.abs(correlation)).toBeLessThan(0.3);
  });
});

function makeLcg(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}
