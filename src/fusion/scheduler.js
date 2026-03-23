// ─── Sensor Scheduler ────────────────────────────────────────────────
// Normalizes different sensor sampling rates to a common timeline.
// Holds last-known value for sensors that report slower than the fusion rate.

export class SensorScheduler {
  constructor() {
    this._latestSamples = new Map(); // sensor name → latest sample
    this._sampleBuffers = new Map(); // sensor name → recent samples array
    this._bufferSize = 100;
  }

  ingest(sample) {
    const name = sample.sensor;
    this._latestSamples.set(name, sample);

    if (!this._sampleBuffers.has(name)) {
      this._sampleBuffers.set(name, []);
    }
    const buf = this._sampleBuffers.get(name);
    buf.push(sample);
    if (buf.length > this._bufferSize) buf.shift();
  }

  getLatest(sensorName) {
    return this._latestSamples.get(sensorName) || null;
  }

  getBuffer(sensorName, maxAge) {
    const buf = this._sampleBuffers.get(sensorName);
    if (!buf) return [];
    if (maxAge === undefined) return buf;
    const cutoff = _now() - maxAge;
    return buf.filter(s => s.t >= cutoff);
  }

  getAllLatest() {
    const snapshot = {};
    for (const [name, sample] of this._latestSamples) {
      snapshot[name] = sample;
    }
    return snapshot;
  }

  hasSensor(name) {
    return this._latestSamples.has(name);
  }

  clear() {
    this._latestSamples.clear();
    this._sampleBuffers.clear();
  }
}

function _now() {
  if (typeof performance !== 'undefined' && performance.now) return performance.now();
  const [s, ns] = process.hrtime();
  return s * 1000 + ns / 1e6;
}
