// ─── Typed EventEmitter ──────────────────────────────────────────────
// Lightweight event system. Works in browser and Node.js.

export class NerveEmitter {
  constructor() {
    this._handlers = new Map();
  }

  on(event, handler) {
    if (!this._handlers.has(event)) this._handlers.set(event, []);
    this._handlers.get(event).push(handler);
    return () => this.off(event, handler);
  }

  off(event, handler) {
    const handlers = this._handlers.get(event);
    if (!handlers) return;
    const idx = handlers.indexOf(handler);
    if (idx >= 0) handlers.splice(idx, 1);
  }

  once(event, handler) {
    const wrapped = (...args) => {
      this.off(event, wrapped);
      handler(...args);
    };
    return this.on(event, wrapped);
  }

  emit(event, data) {
    const handlers = this._handlers.get(event);
    if (!handlers || handlers.length === 0) return false;
    for (let i = 0; i < handlers.length; i++) {
      try {
        handlers[i](data);
      } catch { /* listener errors must not break dispatch */ }
    }
    return true;
  }

  removeAllListeners(event) {
    if (event) {
      this._handlers.delete(event);
    } else {
      this._handlers.clear();
    }
  }

  listenerCount(event) {
    return this._handlers.has(event) ? this._handlers.get(event).length : 0;
  }
}
