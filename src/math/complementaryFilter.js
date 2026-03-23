// ─── Complementary Filter ────────────────────────────────────────────
// Fast IMU orientation estimation: alpha * gyro_integrated + (1-alpha) * accel_derived.
// ~10 lines of core math. Much faster than full EKF for real-time orientation.

export class ComplementaryFilter {
  /**
   * @param {number} alpha - Gyroscope weight (0–1). Default 0.98.
   *   Higher alpha = trust gyro more (less drift correction, smoother).
   *   Lower alpha = trust accelerometer more (more drift correction, noisier).
   */
  constructor(alpha = 0.98) {
    this.alpha = alpha;
    this.pitch = 0; // radians, rotation around X axis
    this.roll = 0;  // radians, rotation around Y axis
    this.initialized = false;
  }

  /**
   * Update orientation estimate from raw sensor data.
   * @param {{ x: number, y: number, z: number }} accel - Accelerometer (m/s² or g)
   * @param {{ x: number, y: number, z: number }} gyro  - Gyroscope (rad/s)
   * @param {number} dt - Time delta in seconds
   * @returns {{ pitch: number, roll: number }}
   */
  update(accel, gyro, dt) {
    // Derive pitch/roll from accelerometer (gravity vector)
    const accelPitch = Math.atan2(accel.y, Math.sqrt(accel.x * accel.x + accel.z * accel.z));
    const accelRoll = Math.atan2(-accel.x, Math.sqrt(accel.y * accel.y + accel.z * accel.z));

    if (!this.initialized) {
      this.pitch = accelPitch;
      this.roll = accelRoll;
      this.initialized = true;
      return this.getOrientation();
    }

    // Integrate gyroscope
    const gyroPitch = this.pitch + gyro.x * dt;
    const gyroRoll = this.roll + gyro.y * dt;

    // Fuse: trust gyro for short-term, accel for long-term drift correction
    this.pitch = this.alpha * gyroPitch + (1 - this.alpha) * accelPitch;
    this.roll = this.alpha * gyroRoll + (1 - this.alpha) * accelRoll;

    return this.getOrientation();
  }

  getOrientation() {
    return {
      pitch: this.pitch,
      roll: this.roll,
      pitchDeg: this.pitch * (180 / Math.PI),
      rollDeg: this.roll * (180 / Math.PI),
    };
  }

  reset() {
    this.pitch = 0;
    this.roll = 0;
    this.initialized = false;
  }
}

/**
 * Compute gravity-removed linear acceleration from raw accel + orientation.
 * @param {{ x: number, y: number, z: number }} accel - Raw accelerometer
 * @param {number} pitch - Current pitch in radians
 * @param {number} roll  - Current roll in radians
 * @param {number} g     - Gravity magnitude (default 9.81)
 * @returns {{ x: number, y: number, z: number }} Linear acceleration
 */
export function removeGravity(accel, pitch, roll, g = 9.81) {
  const gx = -g * Math.sin(roll);
  const gy = g * Math.sin(pitch) * Math.cos(roll);
  const gz = g * Math.cos(pitch) * Math.cos(roll);
  return {
    x: accel.x - gx,
    y: accel.y - gy,
    z: accel.z - gz,
  };
}

/**
 * Compute the magnitude of a 3D vector.
 */
export function magnitude(v) {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}
