// ─── Signal Definitions ──────────────────────────────────────────────
// All signal types, their events, and default confidence thresholds.

export const SIGNAL_EVENTS = {
  CONTEXT_CHANGE:     'context:change',
  ENVIRONMENT_CHANGE: 'environment:change',
  SPATIAL_PEER:       'spatial:peer',
  ATTENTION_CHANGE:   'attention:change',
  AROUSAL_CHANGE:     'arousal:change',
  SENSOR_AVAILABLE:   'sensor:available',
  SENSOR_UNAVAILABLE: 'sensor:unavailable',
  ERROR:              'error',
};

export const ACTIVITIES = ['walking', 'running', 'cycling', 'driving', 'sitting', 'lying_down'];

export const ENVIRONMENTS = ['indoor', 'outdoor'];

export const ROOM_SIZES = ['small', 'medium', 'large'];

export const DEFAULT_THRESHOLDS = {
  minConfidence: 0.6,
  updateRateHz: 10,
  contextHoldMs: 2000,   // hold context for 2s before allowing change
  attentionDecayMs: 5000, // attention decays after 5s without touch
  arousalWindowMs: 10000, // arousal computed over 10s rolling window
};

export function createDefaultSignals() {
  return {
    context: { activity: null, confidence: 0, duration: 0, timestamp: 0 },
    environment: { location: null, roomSize: null, floorLevel: null, floorDelta: 0, confidence: 0, timestamp: 0 },
    spatial: { peers: [], timestamp: 0 },
    attention: { attending: false, confidence: 0, lookAwayDuration: 0, screenFacing: false, timestamp: 0 },
    arousal: { arousal: 0, confidence: 0, components: { touchPressure: 0, scrollVelocity: 0, typingRhythm: 0 }, timestamp: 0 },
  };
}
