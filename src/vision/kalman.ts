import { BoundingBox } from './types';

/**
 * 7-state Linear Kalman Filter matching the canonical SORT / Deep SORT formulation:
 * State vector x = [u, v, s, r, du, dv, ds]^T
 *   u, v : bounding box center coordinates
 *   s    : bounding box scale (area = width * height)
 *   r    : aspect ratio (width / height), assumed constant velocity = 0
 *   du, dv, ds : velocities
 */
export class KalmanBoxFilter {
  // State vector (7)
  public x: Float64Array;
  // Error covariance matrix (7x7 flattened row-major)
  private P: Float64Array;
  // Process noise diagonal (7)
  private Q: Float64Array;
  // Measurement noise diagonal (4)
  private R: Float64Array;

  constructor(bbox: BoundingBox) {
    const z = bboxToZ(bbox);
    this.x = new Float64Array([z[0], z[1], z[2], z[3], 0, 0, 0]);

    // Initialize P with high uncertainty for unobserved initial velocities
    this.P = new Float64Array(49);
    const diagInit = [10, 10, 10, 10, 1000, 1000, 1000];
    for (let i = 0; i < 7; i++) {
      this.P[i * 7 + i] = diagInit[i];
    }

    // Process noise Q (tuned for smooth video tracking)
    this.Q = new Float64Array([1.0, 1.0, 1.0, 0.01, 0.25, 0.25, 0.02]);
    // Measurement noise R
    this.R = new Float64Array([2.5, 2.5, 10.0, 10.0]);
  }

  /**
   * Predicts the next state vector and error covariance using constant-velocity transition F.
   */
  public predict(): BoundingBox {
    // Prevent negative area prediction
    if (this.x[2] + this.x[6] <= 1) {
      this.x[6] = 0;
    }

    // x = F * x (F has 1s on diagonal and F[0,4]=F[1,5]=F[2,6]=1)
    this.x[0] += this.x[4];
    this.x[1] += this.x[5];
    this.x[2] += this.x[6];
    // Mild velocity damping when coasting during occlusion
    this.x[4] *= 0.96;
    this.x[5] *= 0.96;
    this.x[6] *= 0.9;

    // P = F * P * F^T + Q
    const P = this.P;
    const FP = new Float64Array(49);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        let val = P[r * 7 + c];
        if (r < 3) {
          val += P[(r + 4) * 7 + c];
        }
        FP[r * 7 + c] = val;
      }
    }

    const nextP = new Float64Array(49);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        let val = FP[r * 7 + c];
        if (c < 3) {
          val += FP[r * 7 + (c + 4)];
        }
        if (r === c) {
          val += this.Q[r];
        }
        nextP[r * 7 + c] = val;
      }
    }
    this.P = nextP;

    return this.getBbox();
  }

  /**
   * Updates the Kalman state with a matched bounding box measurement.
   */
  public update(bbox: BoundingBox): void {
    const z = bboxToZ(bbox);
    // H selects first 4 state entries: y = z - H*x
    const y = [
      z[0] - this.x[0],
      z[1] - this.x[1],
      z[2] - this.x[2],
      z[3] - this.x[3],
    ];

    // S = H * P * H^T + R (4x4 matrix, top-left 4x4 of P plus R on diag)
    const S: number[][] = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        S[r][c] = this.P[r * 7 + c] + (r === c ? this.R[r] : 0);
      }
    }

    const Sinv = invert4x4(S);
    if (!Sinv) return;

    // Kalman Gain K = P * H^T * S^-1 (7x4)
    const K: number[][] = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          sum += this.P[r * 7 + k] * Sinv[k][c];
        }
        K[r][c] = sum;
      }
    }

    // x = x + K * y
    for (let r = 0; r < 7; r++) {
      let delta = 0;
      for (let c = 0; c < 4; c++) {
        delta += K[r][c] * y[c];
      }
      this.x[r] += delta;
    }

    // P = (I - K * H) * P
    const nextP = new Float64Array(49);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        let val = this.P[r * 7 + c];
        for (let k = 0; k < 4; k++) {
          val -= K[r][k] * this.P[k * 7 + c];
        }
        nextP[r * 7 + c] = val;
      }
    }
    this.P = nextP;
  }

  public getBbox(): BoundingBox {
    const u = this.x[0];
    const v = this.x[1];
    const s = Math.max(4, this.x[2]);
    const r = Math.max(0.15, Math.min(8, this.x[3]));
    const w = Math.sqrt(s * r);
    const h = s / Math.max(1, w);
    return {
      x: u - w / 2,
      y: v - h / 2,
      width: Math.max(2, w),
      height: Math.max(2, h),
    };
  }

  public getVelocity(): { vx: number; vy: number } {
    return { vx: this.x[4], vy: this.x[5] };
  }
}

function bboxToZ(bbox: BoundingBox): [number, number, number, number] {
  const w = Math.max(2, bbox.width);
  const h = Math.max(2, bbox.height);
  return [bbox.x + w / 2, bbox.y + h / 2, w * h, w / h];
}

/**
 * Gauss-Jordan 4x4 matrix inversion for exact Kalman innovation covariance S^-1
 */
function invert4x4(m: number[][]): number[][] | null {
  const a = m.map((row, i) => [
    ...row,
    i === 0 ? 1 : 0,
    i === 1 ? 1 : 0,
    i === 2 ? 1 : 0,
    i === 3 ? 1 : 0,
  ]);

  for (let col = 0; col < 4; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(a[col][col]);
    for (let row = col + 1; row < 4; row++) {
      const val = Math.abs(a[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-9) return null;
    if (pivotRow !== col) {
      const tmp = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmp;
    }

    const pivot = a[col][col];
    for (let j = 0; j < 8; j++) {
      a[col][j] /= pivot;
    }

    for (let row = 0; row < 4; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = 0; j < 8; j++) {
        a[row][j] -= factor * a[col][j];
      }
    }
  }

  return a.map((row) => row.slice(4, 8));
}
