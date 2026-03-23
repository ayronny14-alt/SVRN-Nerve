// ─── Statistics primitives ───────────────────────────────────────────
// Zero-dependency statistical functions for sensor signal processing.
// Mirrors the computeStats pattern from @svrnsec/pulse.

export function mean(arr) {
  if (!arr || arr.length === 0) return 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (v === v) { sum += v; count++; } // NaN guard: NaN !== NaN
  }
  return count > 0 ? sum / count : 0;
}

export function variance(arr, mu) {
  if (!arr || arr.length < 2) return 0;
  if (mu === undefined) mu = mean(arr);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - mu;
    sum += d * d;
  }
  return sum / (arr.length - 1);
}

export function std(arr, mu) {
  return Math.sqrt(variance(arr, mu));
}

export function cv(arr) {
  if (!arr || arr.length < 2) return 0;
  const mu = mean(arr);
  if (Math.abs(mu) < 1e-12) return 0;
  return std(arr, mu) / Math.abs(mu);
}

export function percentile(arr, p) {
  if (!arr || arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function median(arr) {
  return percentile(arr, 50);
}

export function skewness(arr) {
  if (!arr || arr.length < 3) return 0;
  const mu = mean(arr);
  const s = std(arr, mu);
  if (s < 1e-12) return 0;
  const n = arr.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = (arr[i] - mu) / s;
    sum += d * d * d;
  }
  return (n / ((n - 1) * (n - 2))) * sum;
}

export function kurtosis(arr) {
  if (!arr || arr.length < 4) return 0;
  const mu = mean(arr);
  const s = std(arr, mu);
  if (s < 1e-12) return 0;
  const n = arr.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = (arr[i] - mu) / s;
    sum += d * d * d * d;
  }
  const excess = ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * sum
    - (3 * (n - 1) * (n - 1)) / ((n - 2) * (n - 3));
  return excess;
}

export function autocorrelation(arr, lag) {
  if (!arr || arr.length <= lag || lag < 1) return 0;
  const mu = mean(arr);
  const n = arr.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const d = arr[i] - mu;
    den += d * d;
    if (i + lag < n) {
      num += d * (arr[i + lag] - mu);
    }
  }
  if (den < 1e-12) return 0;
  return num / den;
}

export class RollingWindow {
  constructor(size) {
    this.size = size;
    this.buffer = new Float64Array(size);
    this.index = 0;
    this.count = 0;
    this._sum = 0;
    this._sumSq = 0;
  }

  push(value) {
    if (value !== value || !isFinite(value)) return; // NaN/Infinity guard
    if (this.count >= this.size) {
      const old = this.buffer[this.index];
      this._sum -= old;
      this._sumSq -= old * old;
    }
    this.buffer[this.index] = value;
    this._sum += value;
    this._sumSq += value * value;
    this.index = (this.index + 1) % this.size;
    if (this.count < this.size) this.count++;
  }

  get mean() {
    return this.count > 0 ? this._sum / this.count : 0;
  }

  get variance() {
    if (this.count < 2) return 0;
    const mu = this.mean;
    return Math.max(0, this._sumSq / this.count - mu * mu);
  }

  get std() {
    return Math.sqrt(this.variance);
  }

  get cv() {
    const mu = this.mean;
    if (Math.abs(mu) < 1e-12) return 0;
    return this.std / Math.abs(mu);
  }

  get full() {
    return this.count >= this.size;
  }

  toArray() {
    if (this.count < this.size) {
      return Array.from(this.buffer.subarray(0, this.count));
    }
    const out = new Array(this.size);
    for (let i = 0; i < this.size; i++) {
      out[i] = this.buffer[(this.index + i) % this.size];
    }
    return out;
  }
}

export function computeStats(arr) {
  if (!arr || arr.length === 0) {
    return { mean: 0, std: 0, cv: 0, min: 0, max: 0, p25: 0, p50: 0, p75: 0, p95: 0, skewness: 0, kurtosis: 0, n: 0 };
  }
  const mu = mean(arr);
  const s = std(arr, mu);
  return {
    mean: mu,
    std: s,
    cv: Math.abs(mu) > 1e-12 ? s / Math.abs(mu) : 0,
    min: Math.min(...arr),
    max: Math.max(...arr),
    p25: percentile(arr, 25),
    p50: percentile(arr, 50),
    p75: percentile(arr, 75),
    p95: percentile(arr, 95),
    skewness: skewness(arr),
    kurtosis: kurtosis(arr),
    n: arr.length,
  };
}
