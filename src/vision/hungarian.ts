/**
 * Optimal Linear Sum Assignment (Hungarian / Munkres algorithm)
 * Solves minimum-cost bipartite matching for rectangular cost matrices (rows x cols).
 * Returns matched [rowIndex, colIndex] pairs.
 */
export function linearSumAssignment(costMatrix: number[][]): [number, number][] {
  const numRows = costMatrix.length;
  if (numRows === 0) return [];
  const numCols = costMatrix[0].length;
  if (numCols === 0) return [];

  // Transpose if rows > cols so we always solve with n <= m
  const transposed = numRows > numCols;
  const n = transposed ? numCols : numRows;
  const m = transposed ? numRows : numCols;

  // Build 1-indexed cost array for Jonker-Volgenant / shortest-augmenting-path Hungarian variant
  const u = new Float64Array(n + 1);
  const v = new Float64Array(m + 1);
  const p = new Int32Array(m + 1);
  const way = new Int32Array(m + 1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(m + 1).fill(Infinity);
    const used = new Uint8Array(m + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cost = transposed
          ? costMatrix[j - 1][i0 - 1]
          : costMatrix[i0 - 1][j - 1];
        const cur = cost - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignments: [number, number][] = [];
  for (let j = 1; j <= m; j++) {
    if (p[j] !== 0) {
      const row = transposed ? j - 1 : p[j] - 1;
      const col = transposed ? p[j] - 1 : j - 1;
      assignments.push([row, col]);
    }
  }
  return assignments;
}
