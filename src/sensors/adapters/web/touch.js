// ─── Web Touch Adapter ──────────────────────────────────────────────
// Uses PointerEvent (preferred) with fallback to TouchEvent.
// Emits { pressure, x, y } for each pointer/touch interaction.
// Pressure is normalized to [0, 1]; 0.5 default when hardware lacks
// pressure sensitivity.

import { SensorProvider } from '../../SensorProvider.js';

export class WebTouch extends SensorProvider {
  constructor(opts = {}) {
    super('touch', opts);

    this._onPointerMove = null;
    this._onPointerDown = null;
    this._onPointerUp = null;
    this._onTouchMove = null;

    this._usePointer = typeof globalThis.PointerEvent === 'function';
    this._useTouch = typeof globalThis.TouchEvent === 'function';
    this.available = this._usePointer || this._useTouch;

    this._lastY = 0;
    this._lastT = 0;
  }

  async start() {
    if (this.running) return;
    if (!this.available) return;

    if (this._usePointer) {
      this._onPointerMove = (event) => {
        const now = performance.now();
        const velocityY = this._lastT > 0 && (now - this._lastT) > 0
          ? (event.clientY - this._lastY) / ((now - this._lastT) / 1000)
          : 0;
        this._lastY = event.clientY;
        this._lastT = now;

        this._emit({
          pressure: event.pressure > 0 ? event.pressure : 0.5,
          x: event.clientX,
          y: event.clientY,
          velocityY,
        });
      };

      this._onPointerDown = (event) => {
        this._emit({
          pressure: event.pressure > 0 ? event.pressure : 0.5,
          x: event.clientX,
          y: event.clientY,
          type: 'down',
        });
      };

      this._onPointerUp = (event) => {
        this._emit({
          pressure: 0,
          x: event.clientX,
          y: event.clientY,
          type: 'up',
        });
      };

      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
      window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
      window.addEventListener('pointerup', this._onPointerUp, { passive: true });
      this.running = true;
      return;
    }

    if (this._useTouch) {
      this._onTouchMove = (event) => {
        const touch = event.touches[0];
        if (!touch) return;

        const now = performance.now();
        const velocityY = this._lastT > 0 && (now - this._lastT) > 0
          ? (touch.clientY - this._lastY) / ((now - this._lastT) / 1000)
          : 0;
        this._lastY = touch.clientY;
        this._lastT = now;

        this._emit({
          pressure: touch.force > 0 ? touch.force : 0.5,
          x: touch.clientX,
          y: touch.clientY,
          velocityY,
        });
      };

      window.addEventListener('touchmove', this._onTouchMove, { passive: true });
      window.addEventListener('touchstart', this._onTouchMove, { passive: true });
      this.running = true;
      return;
    }

    this.available = false;
  }

  stop() {
    if (this._onPointerMove) {
      window.removeEventListener('pointermove', this._onPointerMove);
      window.removeEventListener('pointerdown', this._onPointerDown);
      window.removeEventListener('pointerup', this._onPointerUp);
      this._onPointerMove = null;
      this._onPointerDown = null;
      this._onPointerUp = null;
    }
    if (this._onTouchMove) {
      window.removeEventListener('touchmove', this._onTouchMove);
      window.removeEventListener('touchstart', this._onTouchMove);
      this._onTouchMove = null;
    }
    this._lastY = 0;
    this._lastT = 0;
    this.running = false;
  }
}
