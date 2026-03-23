// ─── Digital Signal Processing ───────────────────────────────────────
// Radix-2 FFT, RT60 estimation, autocorrelation, windowing.
// Zero dependencies. All operations on plain arrays / Float64Array.

/**
 * Radix-2 Cooley-Tukey FFT. Input is zero-padded to next power of 2.
 * @param {number[]} signal - Real-valued time-domain signal
 * @returns {{ re: Float64Array, im: Float64Array, magnitudes: Float64Array }}
 */
export function fft(signal) {
  const N = nextPow2(signal.length);
  const re = new Float64Array(N);
  const im = new Float64Array(N);

  // Copy input + zero-pad
  for (let i = 0; i < signal.length; i++) re[i] = signal[i];

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  // Butterfly passes
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2;
    const angle = -2 * Math.PI / size;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);

    for (let start = 0; start < N; start += size) {
      let curRe = 1, curIm = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = start + k;
        const oddIdx = start + k + half;

        const tRe = curRe * re[oddIdx] - curIm * im[oddIdx];
        const tIm = curRe * im[oddIdx] + curIm * re[oddIdx];

        re[oddIdx] = re[evenIdx] - tRe;
        im[oddIdx] = im[evenIdx] - tIm;
        re[evenIdx] += tRe;
        im[evenIdx] += tIm;

        const newCurRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = newCurRe;
      }
    }
  }

  // Compute magnitudes
  const magnitudes = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) {
    magnitudes[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / N;
  }

  return { re, im, magnitudes, N };
}

/**
 * Estimate RT60 (reverberation time for 60dB decay) from an impulse response.
 * Uses linear regression on the energy decay curve (Schroeder integration).
 * @param {number[]} impulseResponse - Time-domain impulse response
 * @param {number}   sampleRate      - Samples per second
 * @returns {number} RT60 in seconds (0 if undetectable)
 */
export function estimateRT60(impulseResponse, sampleRate) {
  if (!impulseResponse || impulseResponse.length < 10) return 0;

  // Schroeder backward integration: energy decay curve
  const n = impulseResponse.length;
  const energyDb = new Float64Array(n);
  let cumEnergy = 0;

  // Backward cumulative sum of squared amplitudes
  const backwardEnergy = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    cumEnergy += impulseResponse[i] * impulseResponse[i];
    backwardEnergy[i] = cumEnergy;
  }

  if (cumEnergy < 1e-12) return 0;

  // Convert to dB
  const refEnergy = backwardEnergy[0];
  for (let i = 0; i < n; i++) {
    energyDb[i] = backwardEnergy[i] > 0 ? 10 * Math.log10(backwardEnergy[i] / refEnergy) : -100;
  }

  // Find range -5dB to -35dB for linear regression (T30 method, extrapolate to T60)
  let startIdx = -1, endIdx = -1;
  for (let i = 0; i < n; i++) {
    if (startIdx < 0 && energyDb[i] <= -5) startIdx = i;
    if (energyDb[i] <= -35) { endIdx = i; break; }
  }

  if (startIdx < 0 || endIdx < 0 || endIdx - startIdx < 5) return 0;

  // Linear regression on the decay portion
  const count = endIdx - startIdx + 1;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    const x = i / sampleRate;
    const y = energyDb[i];
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
  }

  const slope = (count * sumXY - sumX * sumY) / (count * sumXX - sumX * sumX);
  if (slope >= 0) return 0; // No decay detected

  // RT60 = time for 60dB decay = -60 / slope
  // But we measured T30 (-5 to -35 = 30dB range), so multiply by 2
  const t30 = -30 / slope;
  return Math.max(0, t30 * 2);
}

/**
 * Normalized autocorrelation at a specific lag.
 * @param {number[]} signal
 * @param {number}   lag
 * @returns {number} Correlation coefficient [-1, 1]
 */
export function autocorrelation(signal, lag) {
  if (!signal || signal.length <= lag || lag < 1) return 0;
  const n = signal.length;
  let mu = 0;
  for (let i = 0; i < n; i++) mu += signal[i];
  mu /= n;

  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const d = signal[i] - mu;
    den += d * d;
    if (i + lag < n) num += d * (signal[i + lag] - mu);
  }
  return den > 1e-12 ? num / den : 0;
}

/**
 * Compute autocorrelation for multiple lags.
 * @param {number[]} signal
 * @param {number}   maxLag
 * @returns {Float64Array} Autocorrelation values for lags 0..maxLag
 */
export function autocorrelationArray(signal, maxLag) {
  const result = new Float64Array(maxLag + 1);
  result[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    result[lag] = autocorrelation(signal, lag);
  }
  return result;
}

/**
 * Compute energy in a frequency band.
 * @param {Float64Array} magnitudes - FFT magnitude spectrum
 * @param {number} loHz - Lower frequency bound
 * @param {number} hiHz - Upper frequency bound
 * @param {number} sampleRate
 * @param {number} N - FFT size
 * @returns {number} Sum of squared magnitudes in the band
 */
export function bandpassEnergy(magnitudes, loHz, hiHz, sampleRate, N) {
  const loIdx = Math.max(0, Math.floor(loHz * N / sampleRate));
  const hiIdx = Math.min(magnitudes.length - 1, Math.ceil(hiHz * N / sampleRate));
  let energy = 0;
  for (let i = loIdx; i <= hiIdx; i++) {
    energy += magnitudes[i] * magnitudes[i];
  }
  return energy;
}

/**
 * Apply Hann window to a signal (reduces spectral leakage for FFT).
 * @param {number[]} signal
 * @returns {Float64Array}
 */
export function windowHann(signal) {
  const n = signal.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = signal[i] * 0.5 * (1 - Math.cos(2 * Math.PI * i / (n - 1)));
  }
  return out;
}

/**
 * Compute the dominant frequency (highest magnitude peak) in a spectrum.
 * @param {Float64Array} magnitudes
 * @param {number} sampleRate
 * @param {number} N - FFT size
 * @param {number} [minHz=0] - Minimum frequency to consider
 * @param {number} [maxHz=Infinity] - Maximum frequency to consider
 * @returns {{ frequency: number, magnitude: number }}
 */
export function dominantFrequency(magnitudes, sampleRate, N, minHz = 0, maxHz = Infinity) {
  const loIdx = Math.max(1, Math.floor(minHz * N / sampleRate));
  const hiIdx = Math.min(magnitudes.length - 1, Math.ceil(maxHz * N / sampleRate));
  let maxMag = 0, maxI = 0;
  for (let i = loIdx; i <= hiIdx; i++) {
    if (magnitudes[i] > maxMag) { maxMag = magnitudes[i]; maxI = i; }
  }
  return { frequency: maxI * sampleRate / N, magnitude: maxMag };
}

/**
 * Cross-correlation between two signals.
 * @param {number[]} a
 * @param {number[]} b
 * @param {number} maxLag
 * @returns {{ lag: number, correlation: number }} Best lag and its correlation
 */
export function crossCorrelation(a, b, maxLag) {
  const n = Math.min(a.length, b.length);
  let muA = 0, muB = 0;
  for (let i = 0; i < n; i++) { muA += a[i]; muB += b[i]; }
  muA /= n; muB /= n;

  let denA = 0, denB = 0;
  for (let i = 0; i < n; i++) {
    denA += (a[i] - muA) ** 2;
    denB += (b[i] - muB) ** 2;
  }
  const den = Math.sqrt(denA * denB);
  if (den < 1e-12) return { lag: 0, correlation: 0 };

  let bestLag = 0, bestCorr = -Infinity;
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let num = 0, count = 0;
    for (let i = 0; i < n; i++) {
      const j = i + lag;
      if (j >= 0 && j < n) {
        num += (a[i] - muA) * (b[j] - muB);
        count++;
      }
    }
    if (count > 0) {
      const corr = num / den;
      if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
    }
  }
  return { lag: bestLag, correlation: bestCorr };
}

function nextPow2(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}
