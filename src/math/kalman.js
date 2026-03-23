// ─── Linear Kalman Filter ────────────────────────────────────────────
// Pure math, zero dependencies. Flat Float64Array matrices for performance.
// Standard predict/update cycle for linear state-space models.

export class KalmanFilter {
  /**
   * @param {object} opts
   * @param {number}    opts.stateSize       - Dimension of state vector (n)
   * @param {number}    opts.measurementSize - Dimension of measurement vector (m)
   * @param {number[]}  opts.F  - State transition matrix (n×n, row-major)
   * @param {number[]}  opts.H  - Observation matrix (m×n, row-major)
   * @param {number[]}  opts.Q  - Process noise covariance (n×n)
   * @param {number[]}  opts.R  - Measurement noise covariance (m×m)
   * @param {number[]}  [opts.x0] - Initial state (n×1), default zeros
   * @param {number[]}  [opts.P0] - Initial covariance (n×n), default identity×1000
   */
  constructor({ stateSize, measurementSize, F, H, Q, R, x0, P0 }) {
    this.n = stateSize;
    this.m = measurementSize;

    this.F = new Float64Array(F);
    this.H = new Float64Array(H);
    this.Q = new Float64Array(Q);
    this.R = new Float64Array(R);

    this.x = new Float64Array(x0 || this.n);
    if (!x0) this.x.fill(0);

    this.P = new Float64Array(P0 || this.n * this.n);
    if (!P0) {
      this.P.fill(0);
      for (let i = 0; i < this.n; i++) this.P[i * this.n + i] = 1000;
    }

    // Pre-allocate work buffers
    this._xp = new Float64Array(this.n);
    this._Pp = new Float64Array(this.n * this.n);
    this._y = new Float64Array(this.m);
    this._S = new Float64Array(this.m * this.m);
    this._K = new Float64Array(this.n * this.m);
    this._tmp_nm = new Float64Array(this.n * this.m);
    this._tmp_nn = new Float64Array(this.n * this.n);
    this._I = new Float64Array(this.n * this.n);
    for (let i = 0; i < this.n; i++) this._I[i * this.n + i] = 1;
  }

  predict(u) {
    const { n, F, Q, x, P } = this;
    const xp = this._xp;
    const Pp = this._Pp;

    // x_pred = F * x (+ B*u if control input provided)
    matMulVec(F, x, xp, n, n);
    if (u) for (let i = 0; i < n; i++) xp[i] += u[i];

    // P_pred = F * P * F^T + Q
    matMul(F, P, this._tmp_nn, n, n, n);
    matMulTransB(this._tmp_nn, F, Pp, n, n, n);
    for (let i = 0; i < n * n; i++) Pp[i] += Q[i];

    this.x.set(xp);
    this.P.set(Pp);
    return this.x;
  }

  update(z) {
    const { n, m, H, R, x, P } = this;
    const y = this._y;
    const S = this._S;
    const K = this._K;

    // Innovation: y = z - H * x
    matMulVec(H, x, y, m, n);
    for (let i = 0; i < m; i++) y[i] = z[i] - y[i];

    // Innovation covariance: S = H * P * H^T + R
    matMul(H, P, this._tmp_nm, m, n, n);
    matMulTransB(this._tmp_nm, H, S, m, n, m);
    for (let i = 0; i < m * m; i++) S[i] += R[i];

    // Kalman gain: K = P * H^T * S^-1
    const Si = invertMatrix(S, m);
    matMulTransA(P, H, this._tmp_nm, n, n, m); // P * H^T → n×m
    matMul(this._tmp_nm, Si, K, n, m, m);

    // State update: x = x + K * y
    const Ky = new Float64Array(n);
    matMulVec(K, y, Ky, n, m);
    for (let i = 0; i < n; i++) x[i] += Ky[i];

    // Covariance update: P = (I - K*H) * P
    matMul(K, H, this._tmp_nn, n, m, n); // K*H → n×n
    const IKH = new Float64Array(n * n);
    for (let i = 0; i < n * n; i++) IKH[i] = this._I[i] - this._tmp_nn[i];
    const Pnew = new Float64Array(n * n);
    matMul(IKH, P, Pnew, n, n, n);
    this.P.set(Pnew);

    return this.x;
  }

  getState() {
    return Array.from(this.x);
  }

  getCovariance() {
    return Array.from(this.P);
  }
}

// ─── 1D convenience ──────────────────────────────────────────────────

export class KalmanFilter1D {
  constructor({ R = 1, Q = 0.01, x0 = 0, P0 = 1 } = {}) {
    this.x = x0;
    this.P = P0;
    this.R = R;
    this.Q = Q;
  }

  predict() {
    this.P += this.Q;
    return this.x;
  }

  update(z) {
    const K = this.P / (this.P + this.R);
    this.x += K * (z - this.x);
    this.P *= (1 - K);
    return this.x;
  }

  filter(z) {
    if (z !== z || !isFinite(z)) return this.x; // NaN/Infinity guard
    this.predict();
    return this.update(z);
  }

  getState() { return this.x; }
  getCovariance() { return this.P; }
}

// ─── Matrix math (row-major Float64Array) ────────────────────────────

export function matMul(A, B, C, rowsA, colsA, colsB) {
  C.fill(0);
  for (let i = 0; i < rowsA; i++) {
    for (let k = 0; k < colsA; k++) {
      const a = A[i * colsA + k];
      if (a === 0) continue;
      for (let j = 0; j < colsB; j++) {
        C[i * colsB + j] += a * B[k * colsB + j];
      }
    }
  }
}

export function matMulVec(A, v, out, rows, cols) {
  out.fill(0);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      out[i] += A[i * cols + j] * v[j];
    }
  }
}

// C = A * B^T  (A: rowsA×colsA, B: rowsB×colsA → C: rowsA×rowsB)
export function matMulTransB(A, B, C, rowsA, colsA, rowsB) {
  C.fill(0);
  for (let i = 0; i < rowsA; i++) {
    for (let j = 0; j < rowsB; j++) {
      let sum = 0;
      for (let k = 0; k < colsA; k++) {
        sum += A[i * colsA + k] * B[j * colsA + k];
      }
      C[i * rowsB + j] = sum;
    }
  }
}

// C = A^T * B  (A: rowsA×colsA, B: rowsA×colsB → C: colsA×colsB)
export function matMulTransA(A, B, C, rowsA, colsA, colsB) {
  C.fill(0);
  for (let i = 0; i < colsA; i++) {
    for (let j = 0; j < colsB; j++) {
      let sum = 0;
      for (let k = 0; k < rowsA; k++) {
        sum += A[k * colsA + i] * B[k * colsB + j];
      }
      C[i * colsB + j] = sum;
    }
  }
}

export function invertMatrix(M, n) {
  if (n === 1) return new Float64Array([1 / M[0]]);
  if (n === 2) {
    const det = M[0] * M[3] - M[1] * M[2];
    if (Math.abs(det) < 1e-15) return new Float64Array(n * n); // singular
    const invDet = 1 / det;
    return new Float64Array([M[3] * invDet, -M[1] * invDet, -M[2] * invDet, M[0] * invDet]);
  }

  // Gauss-Jordan for general n×n
  const aug = new Float64Array(n * 2 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) aug[i * 2 * n + j] = M[i * n + j];
    aug[i * 2 * n + n + i] = 1;
  }
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(aug[col * 2 * n + col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(aug[row * 2 * n + col]);
      if (v > maxVal) { maxVal = v; maxRow = row; }
    }
    if (maxVal < 1e-15) return new Float64Array(n * n);
    if (maxRow !== col) {
      for (let j = 0; j < 2 * n; j++) {
        const tmp = aug[col * 2 * n + j];
        aug[col * 2 * n + j] = aug[maxRow * 2 * n + j];
        aug[maxRow * 2 * n + j] = tmp;
      }
    }
    const pivot = aug[col * 2 * n + col];
    for (let j = 0; j < 2 * n; j++) aug[col * 2 * n + j] /= pivot;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row * 2 * n + col];
      for (let j = 0; j < 2 * n; j++) aug[row * 2 * n + j] -= factor * aug[col * 2 * n + j];
    }
  }
  const inv = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) inv[i * n + j] = aug[i * 2 * n + n + j];
  }
  return inv;
}
