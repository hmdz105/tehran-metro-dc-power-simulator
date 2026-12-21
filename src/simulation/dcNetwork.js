// =========================================================================
// GENERAL TOPOLOGY-BASED DC CIRCUIT SOLVER (NODAL ANALYSIS: G * V = I)
//   Enforces Kirchhoff's Current Law (KCL), Kirchhoff's Voltage Law (KVL),
//   Ohm's Law, Norton/Thevenin sources, switches, and piecewise-linear diodes.
// =========================================================================

export const DC_BLEED_CONDUCTANCE = 1e-9;    // 1 GOhm to GND prevents singular floating islands
export const DC_OPEN_RESISTANCE = 1e9;       // Open switch / open-circuit fault resistance (Ohm)
export const DC_DIODE_ON_RESISTANCE = 1e-3;  // Conducting ideal diode resistance (Ohm)
export const DC_DIODE_OFF_RESISTANCE = 1e9;  // Reverse-biased diode resistance (Ohm)

/**
 * Solves A * x = b using Gaussian elimination with partial pivoting.
 * Mutates copies of A and b; returns solution vector x.
 */
export function solveLinearSystem(matrix, rhs) {
  const n = rhs.length;
  const A = new Array(n);
  const b = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    A[i] = Float64Array.from(matrix[i]);
    b[i] = rhs[i];
  }

  for (let col = 0; col < n; col++) {
    // Partial pivoting: find row with largest absolute value in current column
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(A[row][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = row;
      }
    }

    if (maxAbs < 1e-18) {
      continue;
    }

    if (pivotRow !== col) {
      const tmpRow = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmpRow;
      const tmpB = b[col];
      b[col] = b[pivotRow];
      b[pivotRow] = tmpB;
    }

    const pivot = A[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / pivot;
      if (factor === 0) continue;
      A[row][col] = 0;
      for (let k = col + 1; k < n; k++) {
        A[row][k] -= factor * A[col][k];
      }
      b[row] -= factor * b[col];
    }
  }

  // Back substitution
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let k = i + 1; k < n; k++) {
      sum -= A[i][k] * x[k];
    }
    const diag = A[i][i];
    x[i] = Math.abs(diag) > 1e-18 ? sum / diag : 0;
  }

  return x;
}

/**
 * Solves a DC electrical network of named nodes and components.
 *
 * Supported component types:
 * - { id, type: 'voltage_source', pos, neg, voltage, resistance, enabled? }
 * - { id, type: 'resistor', from, to, resistance }
 * - { id, type: 'switch', from, to, closed, rOn?, rOff? }
 * - { id, type: 'diode', anode, cathode, vf?, rOn?, rOff? }
 *
 * Returns:
 * - nodeVoltages: { [nodeName]: number } (GND is always 0)
 * - branchCurrents: { [componentId]: number } (signed Amps)
 * - diodeStates: { [diodeId]: 'conducting' | 'blocking' }
 * - iterations: number
 * - converged: boolean
 */
export function solveDcNetwork(components, options = {}) {
  const groundNode = options.groundNode || 'GND';
  const maxIterations = options.maxIterations || 32;
  const bleedG = options.bleedConductance ?? DC_BLEED_CONDUCTANCE;

  // 1. Collect unique non-ground nodes
  const nodeIndex = new Map();
  const nodeNames = [];
  const registerNode = (name) => {
    if (!name || name === groundNode || nodeIndex.has(name)) return;
    nodeIndex.set(name, nodeNames.length);
    nodeNames.push(name);
  };

  const diodes = [];
  for (let i = 0; i < components.length; i++) {
    const c = components[i];
    if (c.type === 'voltage_source') {
      registerNode(c.pos);
      registerNode(c.neg);
    } else if (c.type === 'diode') {
      registerNode(c.anode);
      registerNode(c.cathode);
      diodes.push(c);
    } else {
      registerNode(c.from);
      registerNode(c.to);
    }
  }

  const n = nodeNames.length;
  const diodeConducting = new Map();
  for (let i = 0; i < diodes.length; i++) {
    diodeConducting.set(diodes[i].id, false);
  }

  const stampConductance = (G, aIdx, bIdx, g) => {
    if (aIdx !== undefined) G[aIdx][aIdx] += g;
    if (bIdx !== undefined) G[bIdx][bIdx] += g;
    if (aIdx !== undefined && bIdx !== undefined) {
      G[aIdx][bIdx] -= g;
      G[bIdx][aIdx] -= g;
    }
  };

  let sol = new Float64Array(n);
  let iterations = 0;
  let converged = false;

  const getVoltage = (name) => {
    if (name === groundNode) return 0;
    const idx = nodeIndex.get(name);
    return idx !== undefined ? sol[idx] : 0;
  };

  for (let iter = 1; iter <= maxIterations; iter++) {
    iterations = iter;

    // Build G matrix and I vector
    const G = new Array(n);
    const rhs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      G[i] = new Float64Array(n);
      G[i][i] = bleedG; // tiny bleed to GND for numerical stability on isolated islands
    }

    for (let i = 0; i < components.length; i++) {
      const c = components[i];
      if (c.type === 'voltage_source') {
        if (c.enabled === false) continue;
        const r = Math.max(c.resistance ?? 0.01, 1e-6);
        const g = 1 / r;
        const posIdx = nodeIndex.get(c.pos);
        const negIdx = nodeIndex.get(c.neg);
        stampConductance(G, posIdx, negIdx, g);
        const iNorton = c.voltage * g;
        if (posIdx !== undefined) rhs[posIdx] += iNorton;
        if (negIdx !== undefined) rhs[negIdx] -= iNorton;
      } else if (c.type === 'resistor') {
        const r = c.resistance;
        if (!Number.isFinite(r) || r <= 0) continue;
        const g = 1 / r;
        stampConductance(G, nodeIndex.get(c.from), nodeIndex.get(c.to), g);
      } else if (c.type === 'switch') {
        if (!c.closed) continue; // Exact open circuit: G = 0, I = 0
        const r = c.rOn ?? 0.005;
        const g = 1 / r;
        stampConductance(G, nodeIndex.get(c.from), nodeIndex.get(c.to), g);
      } else if (c.type === 'diode') {
        const isOn = diodeConducting.get(c.id);
        if (!isOn) continue; // Ideal reverse-biased blocking diode: G = 0, I = 0
        const aIdx = nodeIndex.get(c.anode);
        const kIdx = nodeIndex.get(c.cathode);
        const r = c.rOn ?? DC_DIODE_ON_RESISTANCE;
        const g = 1 / r;
        stampConductance(G, aIdx, kIdx, g);
        const vf = c.vf ?? 0;
        if (vf !== 0) {
          const iOff = vf * g;
          if (aIdx !== undefined) rhs[aIdx] -= iOff;
          if (kIdx !== undefined) rhs[kIdx] += iOff;
        }
      }
    }

    sol = solveLinearSystem(G, rhs);

    // Check diode state consistency
    let changed = false;
    const singleFlipMode = iter > 16;
    for (let i = 0; i < diodes.length; i++) {
      const d = diodes[i];
      const va = getVoltage(d.anode);
      const vk = getVoltage(d.cathode);
      const vf = d.vf ?? 0;
      const isOn = diodeConducting.get(d.id);
      if (!isOn) {
        if (va - vk > vf + 1e-6) {
          diodeConducting.set(d.id, true);
          changed = true;
          if (singleFlipMode) break;
        }
      } else {
        const rOn = d.rOn ?? DC_DIODE_ON_RESISTANCE;
        const idCurr = (va - vk - vf) / rOn;
        if (idCurr < -1e-9) {
          diodeConducting.set(d.id, false);
          changed = true;
          if (singleFlipMode) break;
        }
      }
    }

    if (!changed) {
      converged = true;
      break;
    }
  }

  // Extract node voltages
  const nodeVoltages = { [groundNode]: 0 };
  for (let i = 0; i < n; i++) {
    nodeVoltages[nodeNames[i]] = sol[i];
  }

  // Extract signed branch currents (Ohm's law per component; exact 0 for open/blocking)
  const branchCurrents = {};
  const diodeStates = {};
  for (let i = 0; i < components.length; i++) {
    const c = components[i];
    if (c.type === 'voltage_source') {
      if (c.enabled === false) {
        branchCurrents[c.id] = 0;
      } else {
        const r = Math.max(c.resistance ?? 0.01, 1e-6);
        const vDiff = getVoltage(c.pos) - getVoltage(c.neg);
        // Positive = current leaving positive terminal (delivering power); Negative = charging
        branchCurrents[c.id] = (c.voltage - vDiff) / r;
      }
    } else if (c.type === 'resistor') {
      const r = c.resistance;
      branchCurrents[c.id] = (!Number.isFinite(r) || r <= 0)
        ? 0
        : (getVoltage(c.from) - getVoltage(c.to)) / r;
    } else if (c.type === 'switch') {
      if (!c.closed) {
        branchCurrents[c.id] = 0;
      } else {
        const r = c.rOn ?? 0.005;
        branchCurrents[c.id] = (getVoltage(c.from) - getVoltage(c.to)) / r;
      }
    } else if (c.type === 'diode') {
      const isOn = diodeConducting.get(c.id);
      if (!isOn) {
        branchCurrents[c.id] = 0;
      } else {
        const r = c.rOn ?? DC_DIODE_ON_RESISTANCE;
        const vf = c.vf ?? 0;
        branchCurrents[c.id] = (getVoltage(c.anode) - getVoltage(c.cathode) - vf) / r;
      }
      diodeStates[c.id] = isOn ? 'conducting' : 'blocking';
    }
  }

  return {
    nodeVoltages,
    branchCurrents,
    diodeStates,
    iterations,
    converged
  };
}
