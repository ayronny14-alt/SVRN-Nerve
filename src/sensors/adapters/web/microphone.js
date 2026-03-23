// ─── Web Microphone Adapter ─────────────────────────────────────────
// Uses AudioContext + AnalyserNode to emit frequency spectrum snapshots.
// Does NOT record raw audio — privacy preserving. Only spectral data
// leaves this adapter. Emits { spectrum: Float64Array }.

import { SensorProvider } from '../../SensorProvider.js';

export class WebMicrophone extends SensorProvider {
  constructor(opts = {}) {
    super('microphone', opts);

    this._audioCtx = null;
    this._analyser = null;
    this._source = null;
    this._stream = null;
    this._interval = null;
    this._fftSize = opts.fftSize ?? 256;

    this.available = !!(
      (typeof globalThis.AudioContext === 'function' ||
       typeof globalThis.webkitAudioContext === 'function') &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    try {
      // Request microphone access
      this._stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      this._audioCtx = new AudioCtx();
      this._analyser = this._audioCtx.createAnalyser();
      this._analyser.fftSize = this._fftSize;
      this._analyser.smoothingTimeConstant = 0.3;

      this._source = this._audioCtx.createMediaStreamSource(this._stream);
      this._source.connect(this._analyser);
      // Do NOT connect analyser to destination — no playback

      const binCount = this._analyser.frequencyBinCount;
      const tempBuffer = new Uint8Array(binCount);
      const intervalMs = Math.round(1000 / this.sampleRateHz);

      this._interval = setInterval(() => {
        this._analyser.getByteFrequencyData(tempBuffer);

        // Convert Uint8 (0-255) to Float64 normalized to roughly dB-like scale
        const spectrum = new Float64Array(binCount);
        for (let i = 0; i < binCount; i++) {
          spectrum[i] = tempBuffer[i] / 255;
        }

        this._emit({ spectrum });
      }, intervalMs);

      this.running = true;
    } catch {
      this.available = false;
    }
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
    if (this._source) {
      this._source.disconnect();
      this._source = null;
    }
    if (this._audioCtx) {
      this._audioCtx.close().catch(() => {});
      this._audioCtx = null;
    }
    if (this._stream) {
      for (const track of this._stream.getTracks()) {
        track.stop();
      }
      this._stream = null;
    }
    this._analyser = null;
    this.running = false;
  }
}
