// ─── Extended Kalman Filter ──────────────────────────────────────────
// For nonlinear state-space models. Uses Jacobian linearization at each step.
// f(x,u) = nonlinear state transition, h(x) = nonlinear observation.

import { matMul, matMulVec, matMulTransA, matMulTransB, invertMatrix } from './kalman.js';

export class ExtendedKalmanFilter {
  /**
   * @param {object} opts
   * @param {number}   opts.stateSize        - n
   * @param {number}   opts.measurementSize  - m
   * @param {Function} opts.f         - State transition: f(x, u?) → x_next (Float64Array)
   * @param {Function} opts.h         - Observation model: h(x) → z_pred (Float64Array)
   * @param {Function} opts.F_jacobian - Jacobian of f w.r.t. x: F(x, u?) → n×n matrix
   * @param {Function} opts.H_jacobian - Jacobian of h w.r.t. x: H(x) → m×n matrix
   * @param {number[]} opts.Q  - Process noise covariance (n×n)
   * @param {number[]} opts.R  - Measurement noise covariance (m×m)
   * @param {number[]} [opts.x0] - Initial state
   * @param {number[]} [opts.P0] - Initial covariance
   */
  constructor({ stateSize, measurementSize, f, h, F_jacobian, H_jacobian, Q, R, x0, P0 }) {
    this.n = stateSize;
    this.m = measurementSize;
    this.f = f;
    this.h = h;
    this.F_jacobian = F_jacobian;
    this.H_jacobian = H_jacobian;
    this.Q = new Float64Array(Q);
    this.R = new Float64Array(R);

    this.x = new Float64Array(x0 || this.n);
    if (!x0) this.x.fill(0);

    this.P = new Float64Array(P0 || this.n * this.n);
    if (!P0) {
      this.P.fill(0);
      for (let i = 0; i < this.n; i++) this.P[i * this.n + i] = 1;
    }
  }

  predict(u) {
    const { n, Q, x, P } = this;

    // Compute Jacobian F at current state
    const F = new Float64Array(this.F_jacobian(x, u));

    // x_pred = f(x, u)
    const xp = new Float64Array(this.f(x, u));

    // P_pred = F * P * F^T + Q
    const FP = new Float64Array(n * n);
    matMul(F, P, FP, n, n, n);
    const Pp = new Float64Array(n * n);
    matMulTransB(FP, F, Pp, n, n, n);
    for (let i = 0; i < n * n; i++) Pp[i] += Q[i];

    this.x.set(xp);
    this.P.set(Pp);
    return Array.from(this.x);
  }

  update(z) {
    const { n, m, R, x, P } = this;

    // Compute Jacobian H at predicted state
    const H = new Float64Array(this.H_jacobian(x));

    // Innovation: y = z - h(x)
    const hx = new Float64Array(this.h(x));
    const y = new Float64Array(m);
    for (let i = 0; i < m; i++) y[i] = z[i] - hx[i];

    // S = H * P * H^T + R
    const HP = new Float64Array(m * n);
    matMul(H, P, HP, m, n, n);
    const S = new Float64Array(m * m);
    matMulTransB(HP, H, S, m, n, m);
    for (let i = 0; i < m * m; i++) S[i] += R[i];

    // K = P * H^T * S^-1
    const Si = invertMatrix(S, m);
    const PHt = new Float64Array(n * m);
    matMulTransA(P, H, PHt, n, n, m); // P is symmetric so P^T = P → P * H^T
    // Actually P * H^T: need rows of P × cols of H^T
    const PHt2 = new Float64Array(n * m);
    matMulTransB(P, H, PHt2, n, n, m);
    const K = new Float64Array(n * m);
    matMul(PHt2, Si, K, n, m, m);

    // x = x + K * y
    const Ky = new Float64Array(n);
    matMulVec(K, y, Ky, n, m);
    for (let i = 0; i < n; i++) x[i] += Ky[i];

    // P = (I - K*H) * P
    const KH = new Float64Array(n * n);
    matMul(K, H, KH, n, m, n);
    const IKH = new Float64Array(n * n);
    for (let i = 0; i < n; i++) IKH[i * n + i] = 1;
    for (let i = 0; i < n * n; i++) IKH[i] -= KH[i];
    const Pnew = new Float64Array(n * n);
    matMul(IKH, P, Pnew, n, n, n);
    this.P.set(Pnew);

    return Array.from(this.x);
  }

  getState() { return Array.from(this.x); }
  getCovariance() { return Array.from(this.P); }
}
