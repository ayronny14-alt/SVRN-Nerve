/**
 * @svrn/nerve — TypeScript Declarations
 * Universal Sensor Fusion Engine
 */

// =============================================================================
// Core Nerve Engine
// =============================================================================

/** Configuration options for the Nerve engine. */
export interface NerveOptions {
  /** Enable activity/context detection (walking, running, etc.). Default: true */
  context?: boolean;
  /** Enable environment mapping (indoor/outdoor, room size, floor level). Default: true */
  environment?: boolean;
  /** Enable spatial awareness (peer-to-peer distance estimation). Default: false */
  spatial?: boolean;
  /** Enable attention estimation (is the user looking at the screen?). Default: true */
  attention?: boolean;
  /** Enable arousal proxy (emotional arousal from motor signals). Default: true */
  arousal?: boolean;
  /** Maximum signal emission rate in Hz. Default: 10 */
  updateRateHz?: number;
  /** Suppress signals below this confidence threshold (0-1). Default: 0.6 */
  minConfidence?: number;
  /** Platform override. Default: 'auto' (detected at runtime). */
  platform?: 'web' | 'react-native' | 'node' | 'auto';
}

/**
 * The main Nerve engine. Orchestrates sensor discovery, fusion, and
 * high-level signal processing.
 *
 * @example
 * ```js
 * import { Nerve } from '@svrn/nerve';
 *
 * const nerve = new Nerve({ context: true, attention: true });
 * nerve.on('context:change', (signal) => console.log(signal.activity));
 * await nerve.start();
 * ```
 */
export class Nerve {
  constructor(opts?: NerveOptions);

  /** Discover sensors and start the fusion pipeline. */
  start(): Promise<void>;

  /** Stop all sensors and the fusion pipeline. */
  stop(): void;

  /**
   * Subscribe to a signal event.
   * @param event - The event name to listen for.
   * @param handler - Callback invoked when the event fires.
   * @returns Unsubscribe function.
   */
  on(event: NerveEvent, handler: (data: any) => void): () => void;

  /**
   * Unsubscribe from a signal event.
   * @param event - The event name to stop listening for.
   * @param handler - The original handler function to remove.
   */
  off(event: NerveEvent, handler: (data: any) => void): void;

  /** Get a snapshot of all current signal states. */
  getSignals(): NerveSignals;

  /** Get the sensor registry (for registering custom/mock sensors). */
  getRegistry(): SensorRegistry;

  /** Get the fusion pipeline (for advanced use). */
  getPipeline(): SensorFusionPipeline;

  /**
   * Check if a specific sensor is available on this device.
   * @param name - Sensor name (e.g. 'accelerometer', 'gyroscope').
   */
  hasSensor(name: string): boolean;

  /**
   * Get the spatial awareness processor (for peer management).
   * Returns null if spatial is disabled.
   */
  getSpatial(): SpatialAwareness | null;

  /** Whether the fusion pipeline is currently running. */
  isRunning(): boolean;
}

// =============================================================================
// Signal Types
// =============================================================================

/** All signal event names emitted by the Nerve engine. */
export type NerveEvent =
  | 'context:change'
  | 'environment:change'
  | 'spatial:peer'
  | 'attention:change'
  | 'arousal:change'
  | 'sensor:available'
  | 'sensor:unavailable'
  | 'error';

/** Snapshot of all current signal states. */
export interface NerveSignals {
  /** Activity/context detection signal. */
  context?: ContextSignal;
  /** Environment mapping signal. */
  environment?: EnvironmentSignal;
  /** Spatial awareness signal. */
  spatial?: SpatialSignal;
  /** Attention estimation signal. */
  attention?: AttentionSignal;
  /** Arousal proxy signal. */
  arousal?: ArousalSignal;
}

/** Recognized physical activities. */
export type Activity = 'walking' | 'running' | 'cycling' | 'driving' | 'sitting' | 'lying_down';

/** Indoor/outdoor location classification. */
export type LocationType = 'indoor' | 'outdoor';

/** Estimated room size from acoustic analysis. */
export type RoomSize = 'small' | 'medium' | 'large';

/** Context detection signal — what the user is physically doing. */
export interface ContextSignal {
  /** Detected physical activity. */
  activity: Activity | null;
  /** Confidence in the activity classification (0-1). */
  confidence: number;
  /** Duration in the current activity (ms since last change). */
  duration: number;
  /** Timestamp of this signal (high-resolution ms). */
  timestamp: number;
}

/** Environment mapping signal — where the user is. */
export interface EnvironmentSignal {
  /** Indoor or outdoor classification. */
  location: LocationType | null;
  /** Estimated room size from microphone RT60 analysis. */
  roomSize: RoomSize | null;
  /** Relative floor level from barometric pressure (0 = baseline). */
  floorLevel: number | null;
  /** Floor level change since last reading. */
  floorDelta: number;
  /** Confidence in the environment classification (0-1). */
  confidence: number;
  /** Timestamp of this signal (high-resolution ms). */
  timestamp: number;
}

/** Spatial awareness signal — nearby peer devices. */
export interface SpatialSignal {
  /** Detected peer devices and their spatial information. */
  peers: SpatialPeer[];
  /** Overall confidence (max of all peer confidences). */
  confidence: number;
  /** Timestamp of this signal (high-resolution ms). */
  timestamp: number;
}

/** A spatially detected peer device. */
export interface SpatialPeer {
  /** Unique identifier for this peer. */
  peerId: string;
  /** Estimated distance in meters (null if only co-location is known). */
  distance: number | null;
  /** Confidence in the distance/co-location estimate (0-1). */
  confidence: number;
  /** Detection method used. */
  method: 'ultrasonic' | 'vibration' | 'magnetic' | null;
}

/** Attention estimation signal — is the user looking at the screen? */
export interface AttentionSignal {
  /** Whether the user appears to be attending to the screen. */
  attending: boolean;
  /** Confidence in the attention estimate (0-1). */
  confidence: number;
  /** How long the user has been looking away (ms). 0 if attending. */
  lookAwayDuration: number;
  /** Whether the device orientation suggests screen-facing posture. */
  screenFacing: boolean;
  /** Timestamp of this signal (high-resolution ms). */
  timestamp: number;
}

/** Arousal proxy signal — emotional arousal from motor signals. */
export interface ArousalSignal {
  /** Estimated arousal level (0 = calm, 1 = agitated). */
  arousal: number;
  /** Confidence in the arousal estimate (0-1). */
  confidence: number;
  /** Component breakdown of the arousal estimate. */
  components: ArousalComponents;
  /** Timestamp of this signal (high-resolution ms). */
  timestamp: number;
}

/** Individual component scores contributing to the arousal estimate. */
export interface ArousalComponents {
  /** Touch pressure variance component (0-1). Higher = more varied pressure. */
  touchPressure: number;
  /** Scroll velocity jitter component (0-1). Higher = jerkier scrolling. */
  scrollVelocity: number;
  /** Typing rhythm irregularity component (0-1). Higher = more inconsistent. */
  typingRhythm: number;
}

// =============================================================================
// Signal Constants
// =============================================================================

/** Map of all signal event name constants. */
export declare const SIGNAL_EVENTS: {
  readonly CONTEXT_CHANGE: 'context:change';
  readonly ENVIRONMENT_CHANGE: 'environment:change';
  readonly SPATIAL_PEER: 'spatial:peer';
  readonly ATTENTION_CHANGE: 'attention:change';
  readonly AROUSAL_CHANGE: 'arousal:change';
  readonly SENSOR_AVAILABLE: 'sensor:available';
  readonly SENSOR_UNAVAILABLE: 'sensor:unavailable';
  readonly ERROR: 'error';
};

/** All recognized physical activities. */
export declare const ACTIVITIES: readonly Activity[];

/** All recognized environment types. */
export declare const ENVIRONMENTS: readonly LocationType[];

/** All recognized room sizes. */
export declare const ROOM_SIZES: readonly RoomSize[];

/** Default configuration thresholds used internally. */
export declare const DEFAULT_THRESHOLDS: {
  readonly minConfidence: number;
  readonly updateRateHz: number;
  readonly contextHoldMs: number;
  readonly attentionDecayMs: number;
  readonly arousalWindowMs: number;
};

/** Create a fresh default signals snapshot with zeroed values. */
export declare function createDefaultSignals(): NerveSignals;

// =============================================================================
// Processors
// =============================================================================

/** Internal fused state object passed to processors each tick. */
export interface FusedState {
  /** IMU fusion output (orientation, linear acceleration, step detection). Null if no accel+gyro. */
  imu: IMUState | null;
  /** Latest raw sensor readings keyed by sensor name. */
  raw: Record<string, any>;
  /** Rolling sample buffers keyed by sensor name. */
  buffers: Record<string, any[]>;
  /** Time delta since last tick in seconds. */
  dt: number;
  /** High-resolution timestamp of this tick (ms). */
  timestamp: number;
}

/** Output of the IMU fusion module. */
export interface IMUState {
  /** Pitch in radians. */
  pitch: number;
  /** Roll in radians. */
  roll: number;
  /** Pitch in degrees. */
  pitchDeg: number;
  /** Roll in degrees. */
  rollDeg: number;
  /** Variance of recent acceleration magnitudes — indicates motion intensity. */
  motionVariance: number;
  /** Detected step frequency in Hz, or null if no periodic gait detected. */
  stepFrequency: number | null;
  /** Dominant gravity axis: 'z' = flat/upright, 'y' = tilted forward, 'x' = on side. */
  gravityAxis: 'x' | 'y' | 'z';
}

/**
 * Activity/context detection processor.
 * Classifies walking, running, cycling, driving, sitting, lying_down
 * from accelerometer + barometer + gyroscope fusion with Kalman smoothing.
 */
export class ContextDetector {
  /** Processor name identifier. */
  readonly name: 'context';
  /** Event name emitted on context changes. */
  readonly eventName: 'context:change';

  constructor(opts?: {
    /** Minimum hold time before allowing activity change (ms). Default: 2000 */
    holdMs?: number;
    /** Minimum confidence to report an activity. Default: 0.5 */
    minConfidence?: number;
  });

  /**
   * Process one fusion tick and return the updated context signal.
   * @param fusedState - Current fused sensor state.
   * @param dt - Time delta in seconds.
   */
  update(fusedState: FusedState, dt: number): ContextSignal;

  /** Get the current signal without running an update. */
  getSignal(timestamp?: number): ContextSignal;

  /** Reset all internal state (filters, activity, confidence). */
  reset(): void;
}

/**
 * Environment mapping processor.
 * Detects indoor/outdoor via light + magnetic + barometric stability,
 * estimates room size via acoustic RT60, tracks floor level via barometric delta.
 */
export class EnvironmentMapper {
  /** Processor name identifier. */
  readonly name: 'environment';
  /** Event name emitted on environment changes. */
  readonly eventName: 'environment:change';

  constructor(opts?: {
    /** Microphone sample rate in Hz for RT60 estimation. Default: 1000 */
    micSampleRate?: number;
  });

  /**
   * Process one fusion tick and return the updated environment signal.
   * @param fusedState - Current fused sensor state.
   * @param dt - Time delta in seconds.
   */
  update(fusedState: FusedState, dt: number): EnvironmentSignal;

  /** Get the current signal without running an update. */
  getSignal(
    timestamp?: number,
    location?: LocationType | null,
    floorData?: { floorLevel: number | null; floorDelta: number },
  ): EnvironmentSignal;

  /** Reset all internal state (filters, baseline pressure, room size). */
  reset(): void;
}

/**
 * Spatial awareness processor.
 * Detects nearby peer devices via ultrasonic ranging, vibration
 * correlation (shared-surface), and magnetic field correlation.
 */
export class SpatialAwareness {
  /** Processor name identifier. */
  readonly name: 'spatial';
  /** Event name emitted on spatial peer updates. */
  readonly eventName: 'spatial:peer';

  constructor(opts?: {});

  /**
   * Process one fusion tick and return the updated spatial signal.
   * @param fusedState - Current fused sensor state.
   * @param dt - Time delta in seconds.
   */
  update(fusedState: FusedState, dt: number): SpatialSignal;

  /**
   * Register a peer device for spatial tracking.
   * @param peerId - Unique peer identifier.
   * @param channel - Communication channel with send(data) and onMessage(cb).
   */
  addPeer(
    peerId: string,
    channel: { send(data: any): void; onMessage(cb: (msg: any) => void): void },
  ): void;

  /** Remove a peer from spatial tracking. */
  removePeer(peerId: string): void;

  /**
   * Compute distance from ultrasonic chirp round-trip time.
   * @param sendTime - Timestamp when the chirp was sent (ms).
   * @param receiveTime - Timestamp when the chirp was received (ms).
   * @returns Distance in meters.
   */
  ultrasonicDistance(sendTime: number, receiveTime: number): number;

  /**
   * Detect co-location via accelerometer cross-correlation.
   * Two devices on the same surface share vibration patterns.
   * @param localAccel - Local accelerometer magnitude buffer.
   * @param remoteAccel - Remote accelerometer magnitude buffer.
   */
  vibrationCorrelation(
    localAccel: number[],
    remoteAccel: number[],
  ): { colocated: boolean; correlation: number };

  /**
   * Detect same-room via magnetic field correlation.
   * Nearby devices see similar building-induced field distortions.
   * @param localMag - Local magnetometer magnitude buffer.
   * @param remoteMag - Remote magnetometer magnitude buffer.
   */
  magneticCorrelation(
    localMag: number[],
    remoteMag: number[],
  ): { sameRoom: boolean; correlation: number };

  /** Get the current signal without running an update. */
  getSignal(timestamp?: number): SpatialSignal;

  /** Reset all internal state and remove all peers. */
  reset(): void;
}

/**
 * Attention estimation processor.
 * Determines if the user is looking at the screen by fusing ambient light,
 * proximity, gyroscope orientation, and touch patterns. Not eye-tracking — physics.
 */
export class AttentionEstimator {
  /** Processor name identifier. */
  readonly name: 'attention';
  /** Event name emitted on attention changes. */
  readonly eventName: 'attention:change';

  constructor(opts?: {
    /** Attention decay time after last touch interaction (ms). Default: 5000 */
    decayMs?: number;
  });

  /**
   * Process one fusion tick and return the updated attention signal.
   * @param fusedState - Current fused sensor state.
   * @param dt - Time delta in seconds.
   */
  update(fusedState: FusedState, dt: number): AttentionSignal;

  /** Get the current signal without running an update. */
  getSignal(timestamp?: number): AttentionSignal;

  /** Reset all internal state (filter, touch time, look-away tracking). */
  reset(): void;
}

/**
 * Arousal proxy processor.
 * Estimates emotional arousal from raw motor signals: touch pressure
 * variance, scroll velocity jitter, and typing rhythm irregularity.
 * Not sentiment analysis — physics.
 */
export class ArousalProxy {
  /** Processor name identifier. */
  readonly name: 'arousal';
  /** Event name emitted on arousal changes. */
  readonly eventName: 'arousal:change';

  constructor(opts?: {
    /** Rolling window duration in ms. Default: 10000 */
    windowMs?: number;
    /** Sample rate used for window sizing. Default: 60 */
    sampleRateHz?: number;
    /** Custom component weights (values should sum to ~1.0). */
    weights?: {
      touchPressure?: number;
      scrollVelocity?: number;
      typingRhythm?: number;
    };
  });

  /**
   * Process one fusion tick and return the updated arousal signal.
   * @param fusedState - Current fused sensor state.
   * @param dt - Time delta in seconds.
   */
  update(fusedState: FusedState, dt: number): ArousalSignal;

  /** Get the current signal without running an update. */
  getSignal(): ArousalSignal;

  /** Reset all internal state (rolling windows, Kalman filter). */
  reset(): void;
}

// =============================================================================
// Math — Kalman Filters
// =============================================================================

/** Options for the multi-dimensional linear Kalman filter. */
export interface KalmanFilterOptions {
  /** Dimension of state vector (n). */
  stateSize: number;
  /** Dimension of measurement vector (m). */
  measurementSize: number;
  /** State transition matrix (n*n, row-major Float64Array layout). */
  F: number[];
  /** Observation matrix (m*n, row-major). */
  H: number[];
  /** Process noise covariance (n*n). */
  Q: number[];
  /** Measurement noise covariance (m*m). */
  R: number[];
  /** Initial state vector (n*1). Default: zeros. */
  x0?: number[];
  /** Initial covariance matrix (n*n). Default: identity * 1000. */
  P0?: number[];
}

/**
 * Multi-dimensional linear Kalman filter.
 * Pure math, zero dependencies. Uses Float64Array matrices for performance.
 * Standard predict/update cycle for linear state-space models.
 *
 * @example
 * ```js
 * const kf = new KalmanFilter({
 *   stateSize: 2, measurementSize: 1,
 *   F: [1, 1, 0, 1],  // position + velocity model
 *   H: [1, 0],
 *   Q: [0.01, 0, 0, 0.01],
 *   R: [1],
 * });
 * kf.predict();
 * kf.update([measuredPosition]);
 * ```
 */
export class KalmanFilter {
  /** State dimension. */
  readonly n: number;
  /** Measurement dimension. */
  readonly m: number;
  /** Current state vector (Float64Array of length n). */
  x: Float64Array;
  /** Current covariance matrix (Float64Array of length n*n). */
  P: Float64Array;

  constructor(opts: KalmanFilterOptions);

  /**
   * Predict step. Propagates state forward using the transition model.
   * @param u - Optional control input vector.
   */
  predict(u?: Float64Array | number[]): Float64Array;

  /**
   * Update step. Incorporates a new measurement.
   * @param z - Measurement vector.
   */
  update(z: Float64Array | number[]): Float64Array;

  /** Get current state as a plain Array. */
  getState(): number[];

  /** Get current covariance as a plain Array (n*n row-major). */
  getCovariance(): number[];
}

/** Options for the 1D scalar Kalman filter. */
export interface KalmanFilter1DOptions {
  /** Measurement noise variance. Default: 1 */
  R?: number;
  /** Process noise variance. Default: 0.01 */
  Q?: number;
  /** Initial state estimate. Default: 0 */
  x0?: number;
  /** Initial covariance (uncertainty). Default: 1 */
  P0?: number;
}

/**
 * Convenience 1D scalar Kalman filter.
 * Perfect for smoothing a single sensor value over time.
 *
 * @example
 * ```js
 * const kf = new KalmanFilter1D({ R: 0.5, Q: 0.1 });
 * const smoothed = kf.filter(noisyReading);
 * ```
 */
export class KalmanFilter1D {
  /** Current state estimate. */
  x: number;
  /** Current uncertainty (covariance). */
  P: number;
  /** Measurement noise variance. */
  R: number;
  /** Process noise variance. */
  Q: number;

  constructor(opts?: KalmanFilter1DOptions);

  /** Predict step — increases uncertainty by Q. Returns predicted state. */
  predict(): number;

  /** Update step with new measurement z. Returns updated state. */
  update(z: number): number;

  /** Combined predict + update convenience method. Returns updated state. */
  filter(z: number): number;

  /** Get current state estimate. */
  getState(): number;

  /** Get current covariance (uncertainty). */
  getCovariance(): number;
}

/** Options for the Extended Kalman Filter. */
export interface ExtendedKalmanFilterOptions {
  /** State dimension (n). */
  stateSize: number;
  /** Measurement dimension (m). */
  measurementSize: number;
  /** Nonlinear state transition function: f(x, u?) -> x_next. */
  f: (x: Float64Array, u?: Float64Array) => Float64Array | number[];
  /** Nonlinear observation function: h(x) -> z_pred. */
  h: (x: Float64Array) => Float64Array | number[];
  /** Jacobian of f w.r.t. x: F(x, u?) -> n*n matrix (row-major). */
  F_jacobian: (x: Float64Array, u?: Float64Array) => Float64Array | number[];
  /** Jacobian of h w.r.t. x: H(x) -> m*n matrix (row-major). */
  H_jacobian: (x: Float64Array) => Float64Array | number[];
  /** Process noise covariance (n*n). */
  Q: number[];
  /** Measurement noise covariance (m*m). */
  R: number[];
  /** Initial state vector (n*1). Default: zeros. */
  x0?: number[];
  /** Initial covariance matrix (n*n). Default: identity. */
  P0?: number[];
}

/**
 * Extended Kalman Filter for nonlinear state-space models.
 * Uses Jacobian linearization at each step for the predict and update equations.
 */
export class ExtendedKalmanFilter {
  /** State dimension. */
  readonly n: number;
  /** Measurement dimension. */
  readonly m: number;
  /** Current state vector (Float64Array of length n). */
  x: Float64Array;
  /** Current covariance matrix (Float64Array of length n*n). */
  P: Float64Array;

  constructor(opts: ExtendedKalmanFilterOptions);

  /**
   * Predict step with optional control input.
   * Uses the nonlinear f() and its Jacobian F_jacobian().
   */
  predict(u?: Float64Array | number[]): number[];

  /**
   * Update step with measurement z.
   * Uses the nonlinear h() and its Jacobian H_jacobian().
   */
  update(z: Float64Array | number[]): number[];

  /** Get current state as a plain Array. */
  getState(): number[];

  /** Get current covariance as a plain Array (n*n row-major). */
  getCovariance(): number[];
}

// =============================================================================
// Math — Matrix Utilities
// =============================================================================

/**
 * Matrix multiplication: C = A * B.
 * All matrices are row-major Float64Array.
 * @param A - Left matrix (rowsA * colsA).
 * @param B - Right matrix (colsA * colsB).
 * @param C - Output matrix (rowsA * colsB). Modified in place.
 * @param rowsA - Number of rows in A.
 * @param colsA - Number of columns in A (= rows in B).
 * @param colsB - Number of columns in B.
 */
export declare function matMul(
  A: Float64Array, B: Float64Array, C: Float64Array,
  rowsA: number, colsA: number, colsB: number,
): void;

/**
 * Matrix-vector multiplication: out = A * v.
 * @param A - Matrix (rows * cols).
 * @param v - Vector (cols).
 * @param out - Output vector (rows). Modified in place.
 * @param rows - Number of rows in A.
 * @param cols - Number of columns in A.
 */
export declare function matMulVec(
  A: Float64Array, v: Float64Array, out: Float64Array,
  rows: number, cols: number,
): void;

/**
 * Matrix multiplication with B transposed: C = A * B^T.
 * @param A - Left matrix (rowsA * colsA).
 * @param B - Right matrix (rowsB * colsA), will be transposed.
 * @param C - Output matrix (rowsA * rowsB). Modified in place.
 */
export declare function matMulTransB(
  A: Float64Array, B: Float64Array, C: Float64Array,
  rowsA: number, colsA: number, rowsB: number,
): void;

/**
 * Matrix multiplication with A transposed: C = A^T * B.
 * @param A - Left matrix (rowsA * colsA), will be transposed.
 * @param B - Right matrix (rowsA * colsB).
 * @param C - Output matrix (colsA * colsB). Modified in place.
 */
export declare function matMulTransA(
  A: Float64Array, B: Float64Array, C: Float64Array,
  rowsA: number, colsA: number, colsB: number,
): void;

/**
 * Invert a square matrix using Gauss-Jordan elimination.
 * @param M - Input matrix (n*n, row-major).
 * @param n - Matrix dimension.
 * @returns Inverted matrix (n*n). Returns zero matrix if singular.
 */
export declare function invertMatrix(M: Float64Array, n: number): Float64Array;

// =============================================================================
// Math — Complementary Filter
// =============================================================================

/** Orientation output from the complementary filter. */
export interface Orientation {
  /** Pitch in radians. */
  pitch: number;
  /** Roll in radians. */
  roll: number;
  /** Pitch in degrees. */
  pitchDeg: number;
  /** Roll in degrees. */
  rollDeg: number;
}

/** 3D vector with x, y, z components. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Complementary filter for fast IMU orientation estimation.
 * Fuses gyroscope integration (short-term accurate) with
 * accelerometer-derived angles (long-term stable, no drift).
 *
 * @example
 * ```js
 * const cf = new ComplementaryFilter(0.98);
 * const orientation = cf.update(accel, gyro, dt);
 * ```
 */
export class ComplementaryFilter {
  /** Gyroscope weight (0-1). Higher = trust gyro more, smoother but more drift. */
  alpha: number;
  /** Current pitch estimate in radians. */
  pitch: number;
  /** Current roll estimate in radians. */
  roll: number;
  /** Whether the filter has been initialized with an accelerometer reading. */
  initialized: boolean;

  /**
   * @param alpha - Gyroscope weight (0-1). Default: 0.98.
   */
  constructor(alpha?: number);

  /**
   * Update orientation estimate from raw sensor data.
   * @param accel - Accelerometer reading (m/s^2 or g).
   * @param gyro - Gyroscope reading (rad/s).
   * @param dt - Time delta in seconds.
   */
  update(accel: Vec3, gyro: Vec3, dt: number): Orientation;

  /** Get current orientation without updating. */
  getOrientation(): Orientation;

  /** Reset to uninitialized state. */
  reset(): void;
}

/**
 * Remove gravity from raw accelerometer data using current orientation.
 * Returns linear acceleration (what the device is actually experiencing
 * beyond gravity).
 *
 * @param accel - Raw accelerometer reading.
 * @param pitch - Current pitch in radians.
 * @param roll - Current roll in radians.
 * @param g - Gravity magnitude (m/s^2). Default: 9.81.
 * @returns Linear acceleration with gravity subtracted.
 */
export declare function removeGravity(accel: Vec3, pitch: number, roll: number, g?: number): Vec3;

/**
 * Compute the Euclidean magnitude of a 3D vector.
 * @param v - Input vector.
 * @returns sqrt(x^2 + y^2 + z^2).
 */
export declare function magnitude(v: Vec3): number;

// =============================================================================
// Math — DSP (Digital Signal Processing)
// =============================================================================

/** FFT result containing real, imaginary, and magnitude components. */
export interface FFTResult {
  /** Real part of the FFT output (length N). */
  re: Float64Array;
  /** Imaginary part of the FFT output (length N). */
  im: Float64Array;
  /** Magnitude spectrum — first N/2 bins, normalized by N. */
  magnitudes: Float64Array;
  /** FFT size (next power of 2 of input length). */
  N: number;
}

/**
 * Radix-2 Cooley-Tukey FFT.
 * Input is zero-padded to the next power of 2.
 * @param signal - Real-valued time-domain signal.
 */
export declare function fft(signal: number[]): FFTResult;

/**
 * Estimate RT60 (reverberation time for 60dB decay) from an impulse response.
 * Uses Schroeder backward integration with linear regression (T30 method,
 * extrapolated to T60).
 *
 * @param impulseResponse - Time-domain impulse response.
 * @param sampleRate - Samples per second.
 * @returns RT60 in seconds (0 if decay is undetectable).
 */
export declare function estimateRT60(impulseResponse: number[], sampleRate: number): number;

/**
 * Normalized autocorrelation at a specific lag.
 * @param signal - Input signal.
 * @param lag - Sample lag (must be >= 1).
 * @returns Correlation coefficient in [-1, 1].
 */
export declare function autocorrelation(signal: number[], lag: number): number;

/**
 * Compute autocorrelation for multiple lags (0 to maxLag).
 * @param signal - Input signal.
 * @param maxLag - Maximum lag to compute.
 * @returns Float64Array of autocorrelation values for lags 0..maxLag.
 */
export declare function autocorrelationArray(signal: number[], maxLag: number): Float64Array;

/**
 * Cross-correlation between two signals.
 * Searches lags from -maxLag to +maxLag and returns the best match.
 *
 * @param a - First signal.
 * @param b - Second signal.
 * @param maxLag - Maximum lag to search in both directions.
 * @returns Best lag and its normalized correlation value.
 */
export declare function crossCorrelation(
  a: number[], b: number[], maxLag: number,
): { lag: number; correlation: number };

/**
 * Compute energy in a frequency band from an FFT magnitude spectrum.
 * @param magnitudes - FFT magnitude spectrum (from fft().magnitudes).
 * @param loHz - Lower frequency bound (Hz).
 * @param hiHz - Upper frequency bound (Hz).
 * @param sampleRate - Original sample rate (Hz).
 * @param N - FFT size.
 * @returns Sum of squared magnitudes in the band.
 */
export declare function bandpassEnergy(
  magnitudes: Float64Array, loHz: number, hiHz: number,
  sampleRate: number, N: number,
): number;

/**
 * Apply a Hann window to a signal (reduces spectral leakage for FFT).
 * @param signal - Input signal.
 * @returns Windowed signal as Float64Array.
 */
export declare function windowHann(signal: number[]): Float64Array;

/**
 * Find the dominant frequency (highest magnitude peak) in a spectrum.
 * @param magnitudes - FFT magnitude spectrum.
 * @param sampleRate - Original sample rate (Hz).
 * @param N - FFT size.
 * @param minHz - Minimum frequency to consider. Default: 0.
 * @param maxHz - Maximum frequency to consider. Default: Infinity.
 */
export declare function dominantFrequency(
  magnitudes: Float64Array, sampleRate: number, N: number,
  minHz?: number, maxHz?: number,
): { frequency: number; magnitude: number };

// =============================================================================
// Math — Statistics
// =============================================================================

/**
 * Compute the arithmetic mean of an array.
 * @returns 0 for empty or null arrays.
 */
export declare function mean(arr: number[]): number;

/**
 * Compute the sample variance of an array (Bessel-corrected, n-1 denominator).
 * @param arr - Input array.
 * @param mu - Pre-computed mean (optional, computed if not provided).
 */
export declare function variance(arr: number[], mu?: number): number;

/**
 * Compute the sample standard deviation of an array.
 * @param arr - Input array.
 * @param mu - Pre-computed mean (optional).
 */
export declare function std(arr: number[], mu?: number): number;

/**
 * Compute the coefficient of variation (std / |mean|).
 * Returns 0 if mean is near zero.
 */
export declare function cv(arr: number[]): number;

/**
 * Compute the p-th percentile of an array using linear interpolation.
 * @param arr - Input array (will be sorted internally).
 * @param p - Percentile value (0-100).
 */
export declare function percentile(arr: number[], p: number): number;

/**
 * Compute the median (50th percentile) of an array.
 */
export declare function median(arr: number[]): number;

/**
 * Compute the sample skewness (measure of distribution asymmetry).
 * Positive = right-tailed, negative = left-tailed, 0 = symmetric.
 */
export declare function skewness(arr: number[]): number;

/**
 * Compute the excess kurtosis (measure of distribution tailedness).
 * Positive = heavy-tailed, negative = light-tailed, 0 = normal-like.
 */
export declare function kurtosis(arr: number[]): number;

/** Comprehensive statistics summary returned by computeStats(). */
export interface Stats {
  /** Arithmetic mean. */
  mean: number;
  /** Sample standard deviation. */
  std: number;
  /** Coefficient of variation (std / |mean|). */
  cv: number;
  /** Minimum value. */
  min: number;
  /** Maximum value. */
  max: number;
  /** 25th percentile. */
  p25: number;
  /** 50th percentile (median). */
  p50: number;
  /** 75th percentile. */
  p75: number;
  /** 95th percentile. */
  p95: number;
  /** Sample skewness. */
  skewness: number;
  /** Excess kurtosis. */
  kurtosis: number;
  /** Number of values. */
  n: number;
}

/**
 * Compute a comprehensive statistics summary for an array.
 * Returns zeroed stats for empty or null arrays.
 */
export declare function computeStats(arr: number[]): Stats;

/**
 * Fixed-size rolling window with O(1) incremental mean, variance, std, and cv.
 * Backed by a circular Float64Array buffer. Old values are evicted when full.
 *
 * @example
 * ```js
 * const win = new RollingWindow(100);
 * win.push(42);
 * console.log(win.mean, win.std);
 * ```
 */
export class RollingWindow {
  /** Maximum window size. */
  readonly size: number;
  /** Number of values currently in the window. */
  readonly count: number;
  /** Current rolling mean. */
  readonly mean: number;
  /** Current rolling variance. */
  readonly variance: number;
  /** Current rolling standard deviation. */
  readonly std: number;
  /** Current rolling coefficient of variation. */
  readonly cv: number;
  /** Whether the window buffer is full. */
  readonly full: boolean;

  /**
   * @param size - Maximum number of values in the window.
   */
  constructor(size: number);

  /** Push a new value into the window. Oldest value is evicted when full. */
  push(value: number): void;

  /** Return the window contents as an ordered array (oldest to newest). */
  toArray(): number[];
}

// =============================================================================
// Sensors
// =============================================================================

/** Sensor type metadata: axis names and measurement unit. */
export interface SensorType {
  /** Named axes in the sample (e.g. ['x', 'y', 'z'] or ['lux']). */
  axes: string[];
  /** Measurement unit string (e.g. 'm/s^2', 'hPa', 'lux'). */
  unit: string;
}

/** Map of all known sensor types and their expected sample shapes. */
export declare const SENSOR_TYPES: {
  readonly accelerometer:  SensorType;
  readonly gyroscope:      SensorType;
  readonly magnetometer:   SensorType;
  readonly barometer:      SensorType;
  readonly ambientLight:   SensorType;
  readonly proximity:      SensorType;
  readonly microphone:     SensorType;
  readonly orientation:    SensorType;
  readonly touch:          SensorType;
  readonly battery:        SensorType;
};

/** A timestamped sensor sample emitted by SensorProvider._emit(). */
export interface SensorSample {
  /** High-resolution timestamp (ms). */
  t: number;
  /** Sensor name that produced this sample. */
  sensor: string;
  /** Additional sensor-specific fields (x, y, z, pressure, lux, etc.). */
  [key: string]: any;
}

/**
 * Base class for all sensor adapters. Every platform (Web, React Native,
 * Node.js mock) implements this contract.
 */
export class SensorProvider {
  /** Sensor identifier (e.g. 'accelerometer', 'gyroscope'). */
  readonly name: string;
  /** Desired sampling rate in Hz. */
  sampleRateHz: number;
  /** Whether this sensor API is available on the current platform. */
  available: boolean;
  /** Whether this sensor is currently streaming data. */
  running: boolean;

  /**
   * @param name - Sensor identifier.
   * @param opts - Options.
   */
  constructor(name: string, opts?: { sampleRateHz?: number });

  /** Start the sensor. Must be implemented by subclasses. */
  start(): Promise<void>;

  /** Stop the sensor. Must be implemented by subclasses. */
  stop(): void;

  /** Whether the sensor API is available on this device. */
  isAvailable(): boolean;

  /** Whether the sensor is currently streaming data. */
  isRunning(): boolean;

  /**
   * Subscribe to sensor data.
   * @param cb - Callback invoked with each new sample.
   * @returns Unsubscribe function.
   */
  onData(cb: (sample: SensorSample) => void): () => void;

  /** Get the most recent sample, or null if none received. */
  getLastSample(): SensorSample | null;
}

/**
 * Auto-discovers available sensors on the current platform.
 * Returns a Map of sensor names to SensorProvider instances.
 */
export class SensorRegistry {
  /** Detected or configured platform. */
  readonly platform: 'web' | 'react-native' | 'node';

  /**
   * @param platform - Target platform. 'auto' detects at runtime.
   */
  constructor(platform?: 'web' | 'react-native' | 'node' | 'auto');

  /** Discover all available sensors on the current platform. */
  discover(): Promise<Map<string, SensorProvider>>;

  /**
   * Register a custom sensor provider (e.g. a mock for testing).
   * @param name - Sensor name.
   * @param provider - SensorProvider instance.
   */
  register(name: string, provider: SensorProvider): void;

  /** Get a sensor provider by name. Returns null if not registered. */
  get(name: string): SensorProvider | null;

  /** Get all registered sensor providers. */
  getAll(): Map<string, SensorProvider>;

  /** Check if a sensor is registered. */
  has(name: string): boolean;

  /** Get names of all available sensors. */
  available(): string[];

  /** Start all registered sensors. */
  startAll(): Promise<void>;

  /** Stop all registered sensors. */
  stopAll(): void;
}

/**
 * Simulated sensor provider for Node.js testing.
 * Produces deterministic, reproducible data using a seeded LCG PRNG.
 * Same pattern as pulse's test generators.
 *
 * @example
 * ```js
 * const accel = new SimulatedSensorProvider('accelerometer', {
 *   generator: (t, dt, rng) => ({ x: rng(), y: rng(), z: 9.81 + rng() * 0.1 }),
 *   seed: 42,
 * });
 * await accel.start();
 * ```
 */
export class SimulatedSensorProvider extends SensorProvider {
  constructor(name: string, opts?: {
    /** Generator function: (time, dt, rng) => sample object. */
    generator: (t: number, dt: number, rng: () => number) => Record<string, any>;
    /** Sampling rate in Hz. Default: 60 */
    sampleRateHz?: number;
    /** PRNG seed for reproducibility. Default: 42 */
    seed?: number;
  });

  /** Start emitting samples at the configured rate. */
  start(): Promise<void>;

  /** Stop emitting samples. */
  stop(): void;

  /** Feed a single sample manually (for synchronous testing). */
  feed(sample: Record<string, any>): void;

  /**
   * Generate N samples synchronously and return them.
   * Also triggers onData callbacks for each sample.
   * @param n - Number of samples to generate.
   */
  generateSync(n: number): SensorSample[];
}

// =============================================================================
// Fusion Pipeline
// =============================================================================

/**
 * Central sensor fusion orchestrator.
 * Registers sensors and processors, runs a fusion loop at a configurable
 * rate, and emits signals when processor outputs change.
 */
export class SensorFusionPipeline extends NerveEmitter {
  /** Fusion loop rate in Hz. */
  fusionRateHz: number;
  /** Minimum confidence threshold for emitting signals. */
  minConfidence: number;

  constructor(opts?: {
    /** Fusion loop rate in Hz. Default: 30 */
    fusionRateHz?: number;
    /** Minimum confidence to emit signals. Default: 0.6 */
    minConfidence?: number;
  });

  /** Register a sensor provider to feed data into the pipeline. */
  registerSensor(provider: SensorProvider): void;

  /** Register a processor to consume fused state each tick. */
  registerProcessor(
    processor: ContextDetector | EnvironmentMapper | SpatialAwareness | AttentionEstimator | ArousalProxy,
  ): void;

  /** Start all sensors and begin the fusion loop. */
  start(): Promise<void>;

  /** Stop all sensors and the fusion loop. */
  stop(): void;

  /** Execute one fusion tick manually (for synchronous testing). */
  tick(): void;

  /** Get a snapshot of all current signal states. */
  getSignals(): NerveSignals;

  /** Get the underlying sensor scheduler. */
  getScheduler(): SensorScheduler;

  /** Whether the pipeline is currently running. */
  isRunning(): boolean;
}

/**
 * IMU fusion module.
 * Combines accelerometer + gyroscope into orientation, linear acceleration,
 * motion variance, and step frequency detection via autocorrelation.
 */
export class IMUFusion {
  constructor(opts?: {
    /** Complementary filter alpha (gyro weight, 0-1). Default: 0.98 */
    alpha?: number;
    /** Maximum accel magnitude buffer size for step detection. Default: 256 */
    bufferSize?: number;
  });

  /**
   * Update with new sensor readings.
   * @param accel - Accelerometer reading {x, y, z} in m/s^2.
   * @param gyro - Gyroscope reading {x, y, z} in rad/s.
   * @param timestamp - High-resolution timestamp in ms.
   */
  update(accel: Vec3, gyro: Vec3, timestamp: number): IMUState;

  /** Get current state without updating. */
  getState(): IMUState;

  /** Reset all internal state (filter, buffers, step detection). */
  reset(): void;
}

/**
 * Normalizes different sensor sampling rates to a common timeline.
 * Holds the last-known value for sensors that report slower than the fusion rate.
 */
export class SensorScheduler {
  constructor();

  /** Ingest a timestamped sensor sample into the scheduler. */
  ingest(sample: SensorSample): void;

  /** Get the latest sample from a specific sensor. Returns null if no data. */
  getLatest(sensorName: string): SensorSample | null;

  /**
   * Get the sample buffer for a specific sensor.
   * @param sensorName - Sensor name.
   * @param maxAge - Optional max age in ms to filter samples.
   */
  getBuffer(sensorName: string, maxAge?: number): SensorSample[];

  /** Get the latest samples from all sensors as a keyed object. */
  getAllLatest(): Record<string, SensorSample>;

  /** Check if any data has been received from a sensor. */
  hasSensor(name: string): boolean;

  /** Clear all stored samples and latest readings. */
  clear(): void;
}

// =============================================================================
// Events
// =============================================================================

/**
 * Lightweight typed event emitter.
 * Works in both browser and Node.js environments. Used as the base class
 * for SensorFusionPipeline.
 */
export class NerveEmitter {
  constructor();

  /**
   * Subscribe to an event.
   * @param event - Event name.
   * @param handler - Callback invoked when the event fires.
   * @returns Unsubscribe function.
   */
  on(event: string, handler: (...args: any[]) => void): () => void;

  /**
   * Unsubscribe a handler from an event.
   * @param event - Event name.
   * @param handler - The original handler function to remove.
   */
  off(event: string, handler: (...args: any[]) => void): void;

  /**
   * Subscribe to an event — automatically unsubscribes after the first call.
   * @returns Unsubscribe function.
   */
  once(event: string, handler: (...args: any[]) => void): () => void;

  /**
   * Emit an event with optional data.
   * @returns true if any handlers were called.
   */
  emit(event: string, data?: any): boolean;

  /**
   * Remove all listeners for an event, or all listeners on this emitter
   * if no event is specified.
   */
  removeAllListeners(event?: string): void;

  /** Get the number of listeners registered for an event. */
  listenerCount(event: string): number;
}

// =============================================================================
// React Hooks (import from '@svrn/nerve/react')
// =============================================================================

/** Options for the useNerve hook. */
export interface UseNerveOptions extends NerveOptions {
  /** Start the engine automatically on mount. Default: false */
  autoRun?: boolean;
}

/** Return type of the useNerve hook. */
export interface UseNerveReturn {
  /** Current signal states (updated reactively). */
  signals: NerveSignals;
  /** Whether the engine is running. */
  isRunning: boolean;
  /** Any error from the engine. */
  error: Error | null;
  /** Start the engine manually. */
  start: () => Promise<void>;
  /** Stop the engine. */
  stop: () => void;
  /** The underlying Nerve instance, or null if not started. */
  nerve: Nerve | null;
}

/**
 * React hook for the full Nerve engine.
 * Manages lifecycle and provides reactive signal state.
 *
 * @example
 * ```tsx
 * import { useNerve } from '@svrn/nerve/react';
 *
 * function App() {
 *   const { signals, start, isRunning } = useNerve({ autoRun: true });
 *   return <div>{signals.context?.activity}</div>;
 * }
 * ```
 */
export declare function useNerve(opts?: UseNerveOptions): UseNerveReturn;

/** Return type of the useContext hook. */
export interface UseContextReturn {
  /** Current detected activity (walking, running, etc.). */
  activity: Activity | null;
  /** Confidence in the activity classification (0-1). */
  confidence: number;
}

/**
 * React hook for activity/context detection only.
 * Starts a Nerve instance with only the context processor enabled.
 */
export declare function useContext(opts?: NerveOptions): UseContextReturn;

/** Return type of the useAttention hook. */
export interface UseAttentionReturn {
  /** Whether the user appears to be attending to the screen. */
  attending: boolean;
  /** Confidence in the attention estimate (0-1). */
  confidence: number;
  /** How long the user has been looking away (ms). 0 if attending. */
  lookAwayDuration: number;
}

/**
 * React hook for attention estimation only.
 * Starts a Nerve instance with only the attention processor enabled.
 */
export declare function useAttention(opts?: NerveOptions): UseAttentionReturn;

/** Return type of the useEnvironment hook. */
export interface UseEnvironmentReturn {
  /** Indoor or outdoor classification. */
  location: LocationType | null;
  /** Estimated room size from acoustic analysis. */
  roomSize: RoomSize | null;
  /** Relative floor level from barometric pressure. */
  floorLevel: number | null;
}

/**
 * React hook for environment mapping only.
 * Starts a Nerve instance with only the environment processor enabled.
 */
export declare function useEnvironment(opts?: NerveOptions): UseEnvironmentReturn;

/** Return type of the useArousal hook. */
export interface UseArousalReturn {
  /** Estimated arousal level (0 = calm, 1 = agitated). */
  arousal: number;
  /** Confidence in the arousal estimate (0-1). */
  confidence: number;
  /** Component breakdown (touchPressure, scrollVelocity, typingRhythm). */
  components: ArousalComponents;
}

/**
 * React hook for arousal estimation only.
 * Starts a Nerve instance with only the arousal processor enabled.
 */
export declare function useArousal(opts?: NerveOptions): UseArousalReturn;

// =============================================================================
// React Native Hooks (import from '@svrn/nerve/react-native')
// =============================================================================

/** Options for the useNerveNative hook. */
export interface UseNerveNativeOptions extends Omit<NerveOptions, 'platform'> {
  /** Start the engine automatically on mount. Default: false */
  autoRun?: boolean;
}

/** Return type of the useNerveNative hook. */
export interface UseNerveNativeReturn {
  /** Current signal states (updated reactively). */
  signals: NerveSignals;
  /** Whether the engine is running. */
  isRunning: boolean;
  /** Any error from the engine. */
  error: Error | null;
  /** Start the engine manually. */
  start: () => Promise<void>;
  /** Stop the engine. */
  stop: () => void;
}

/**
 * React Native hook for the Nerve engine.
 * Automatically configures react-native platform adapters (expo-sensors).
 * Same API as useNerve but pre-configured for mobile.
 *
 * @example
 * ```tsx
 * import { useNerveNative } from '@svrn/nerve/react-native';
 *
 * function App() {
 *   const { signals, start, isRunning } = useNerveNative({ autoRun: true });
 *   return <Text>{signals.context?.activity}</Text>;
 * }
 * ```
 */
export declare function useNerveNative(opts?: UseNerveNativeOptions): UseNerveNativeReturn;

// =============================================================================
// Web Sensor Adapters
// =============================================================================

/**
 * Web Accelerometer adapter.
 * Uses the Generic Sensor API (Accelerometer) with fallback to DeviceMotionEvent.
 * Emits { x, y, z } in m/s^2.
 */
export class WebAccelerometer extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Gyroscope adapter.
 * Uses the Generic Sensor API (Gyroscope) with fallback to
 * DeviceMotionEvent.rotationRate (converted from deg/s to rad/s).
 * Emits { x, y, z } in rad/s.
 */
export class WebGyroscope extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Magnetometer adapter.
 * Uses the Generic Sensor API (Magnetometer).
 * Emits { x, y, z } in uT. Limited browser support (Chrome 67+ behind flag).
 */
export class WebMagnetometer extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Barometer adapter.
 * Uses the experimental Barometer or PressureSensor API.
 * Emits { pressure } in hPa.
 * Very limited browser support — available=false on most browsers.
 */
export class WebBarometer extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Ambient Light adapter.
 * Uses the AmbientLightSensor API.
 * Emits { lux }. Chrome 56+ behind flag, requires HTTPS.
 */
export class WebAmbientLight extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Proximity adapter.
 * Uses ProximitySensor API with fallback to legacy deviceproximity event.
 * Emits { near: boolean, distance: number }.
 * Extremely limited browser support.
 */
export class WebProximity extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Microphone adapter (privacy preserving).
 * Uses AudioContext + AnalyserNode to emit frequency spectrum snapshots.
 * Does NOT record or emit raw audio — only spectral power data.
 * Emits { spectrum: Float64Array }.
 */
export class WebMicrophone extends SensorProvider {
  constructor(opts?: {
    /** Sampling rate for spectrum snapshots in Hz. Default: 60 */
    sampleRateHz?: number;
    /** FFT size for the AnalyserNode. Default: 256 */
    fftSize?: number;
  });
}

/**
 * Web Orientation adapter.
 * Uses DeviceOrientationEvent (with iOS 13+ permission handling).
 * Emits { alpha, beta, gamma } in degrees.
 * alpha: 0-360 (compass), beta: -180 to 180, gamma: -90 to 90.
 */
export class WebOrientation extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Touch adapter.
 * Uses PointerEvent (preferred) with fallback to TouchEvent.
 * Emits { pressure, x, y, velocityY?, type? }.
 * Pressure is normalized to [0, 1]; defaults to 0.5 when hardware lacks
 * pressure sensitivity.
 */
export class WebTouch extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}

/**
 * Web Battery adapter.
 * Uses the Battery Status API (navigator.getBattery()).
 * Emits { level: number, charging: boolean, dischargeRate: number }.
 * level: 0-1 fraction, dischargeRate: seconds until empty (Infinity if charging).
 */
export class WebBattery extends SensorProvider {
  constructor(opts?: { sampleRateHz?: number });
}
