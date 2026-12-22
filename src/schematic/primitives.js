// =========================================================================
// SVG Schematic Primitives (Wires, Bridges, Grounds, MCBs, Diodes, Relays)
// =========================================================================
import { SVG_NS } from '../state/constants.js';
import { state } from '../state/store.js';
import { schematicVisuals } from './registry.js';

const ACM_VOLTAGE_COLOR_THRESHOLD = 107.5;

function resolveWireColorFn(opts) {
  if (opts.ground) return () => '#9ca3af';
  if (typeof opts.colorFn === 'function') return opts.colorFn;
  if (opts.probe && opts.probe.node) {
    const nodeKey = opts.probe.node;
    return () => ((state.nodeVoltages && state.nodeVoltages[nodeKey]) || 0) >= ACM_VOLTAGE_COLOR_THRESHOLD
      ? '#10b981'
      : '#f59e0b';
  }
  return () => '#f59e0b';
}

export function el(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export function addWire(pts, opts = {}) {
  const baseLayer = document.getElementById('layer-wires-base');
  const flowLayer = document.getElementById('layer-wires-flow');
  const d = pts.map((p, i) => (i === 0 ? `M ${p[0]} ${p[1]}` : `L ${p[0]} ${p[1]}`)).join(' ');

  const base = el('path', {
    d, fill: 'none',
    stroke: opts.ground ? '#475569' : '#334155',
    'stroke-width': opts.ground ? 1.8 : 2.3,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  }, baseLayer);

  let flow = null;
  let wireEntry = null;
  if (typeof opts.evalFn === 'function') {
    flow = el('path', {
      d, fill: 'none',
      stroke: opts.ground ? '#9ca3af' : '#f59e0b',
      'stroke-width': opts.ground ? 2.4 : 3.0,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      visibility: 'hidden'
    }, flowLayer);
    wireEntry = {
      base, flow,
      evalFn: opts.evalFn,
      flowFn: opts.flowFn || null,
      colorFn: resolveWireColorFn(opts),
      reverseFn: opts.reverseFn || null,
      isGround: !!opts.ground,
      probe: opts.probe || (opts.ground ? { node: 'GND', label: 'Wire 100 (GND)' } : null),
      hitPath: null
    };
    schematicVisuals.wireElements.push(wireEntry);
  }

  // Transparent wide hit-target path for the interactive Voltage Probe tool
  const probeLayer = document.getElementById('layer-probe');
  if (probeLayer && wireEntry) {
    const idx = schematicVisuals.wireElements.length - 1;
    const hitPath = el('path', {
      d, fill: 'none',
      stroke: 'transparent',
      'stroke-width': 14,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      class: 'wire-probe-hit',
      'data-wire-idx': idx
    }, probeLayer);
    wireEntry.hitPath = hitPath;
  }

  const connLayer = document.getElementById('layer-connectors');
  if (opts.junctionStart) {
    el('circle', { cx: pts[0][0], cy: pts[0][1], r: 3.4, fill: '#94a3b8' }, connLayer);
  }
  if (opts.junctionEnd) {
    const last = pts[pts.length - 1];
    el('circle', { cx: last[0], cy: last[1], r: 3.4, fill: '#94a3b8' }, connLayer);
  }
}

export function addArcBridge(x, y, color = '#94a3b8') {
  const connLayer = document.getElementById('layer-connectors');
  el('path', {
    d: `M ${x} ${y - 6} A 6 6 0 0 1 ${x} ${y + 6}`,
    fill: 'none', stroke: '#0c1322', 'stroke-width': 5
  }, connLayer);
  el('path', {
    d: `M ${x} ${y - 6} A 6 6 0 0 1 ${x} ${y + 6}`,
    fill: 'none', stroke: color, 'stroke-width': 1.8, opacity: 0.7
  }, connLayer);
}

export function addGround100(x, y, label = '100') {
  const compLayer = document.getElementById('layer-components');
  const g = el('g', { transform: `translate(${x}, ${y})` }, compLayer);
  el('line', { x1: -11, y1: 0, x2: 11, y2: 0, stroke: '#94a3b8', 'stroke-width': 2 }, g);
  el('line', { x1: -7, y1: 4, x2: 7, y2: 4, stroke: '#94a3b8', 'stroke-width': 1.8 }, g);
  el('line', { x1: -3, y1: 8, x2: 3, y2: 8, stroke: '#94a3b8', 'stroke-width': 1.6 }, g);
  el('text', {
    x: 0, y: 20, 'text-anchor': 'middle', fill: '#94a3b8',
    'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700'
  }, g).textContent = label;
}

export function addMCB(id, x, y, label, wireNum, loadTitle, dwgRef, orientation = 'vertical', labelPos = 'bottom', onToggleBreaker = null) {
  const compLayer = document.getElementById('layer-components');
  const g = el('g', { class: 'interactive-breaker', transform: `translate(${x}, ${y})` }, compLayer);

  if (orientation === 'horizontal') {
    el('rect', { x: -4, y: -16, width: 48, height: 32, rx: 5, fill: 'transparent', class: 'breaker-hit' }, g);
    el('line', { x1: 0, y1: -5, x2: 0, y2: 5, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
    el('line', { x1: 40, y1: -5, x2: 40, y2: 5, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
    const blade = el('line', {
      x1: 0, y1: 0, x2: 40, y2: 0,
      stroke: '#34d399', 'stroke-width': 2.8, 'stroke-linecap': 'round'
    }, g);
    const badge = el('text', {
      x: 20, y: -11, 'text-anchor': 'middle', fill: '#e2e8f0',
      'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700'
    }, g);
    badge.textContent = label;
    if (loadTitle) {
      el('text', {
        x: 20, y: 18, 'text-anchor': 'middle', fill: '#94a3b8',
        'font-family': '-apple-system, sans-serif', 'font-size': 9, 'font-weight': '600'
      }, g).textContent = loadTitle;
    }
    if (onToggleBreaker) {
      g.addEventListener('click', (e) => { e.stopPropagation(); onToggleBreaker(id); });
    }
    schematicVisuals.mcbVisuals[id] = { blade, badge, orientation: 'horizontal' };
    return;
  }

  // Vertical Miniature Circuit Breaker (single-pole or double-pole)
  const isDouble = !!(orientation && typeof orientation === 'object' && orientation.doublePole);
  const poleDx = isDouble ? (orientation.poleDx || 22) : 0;
  const gndWire = isDouble ? (orientation.gndWire || '') : '';

  el('rect', { x: -24, y: -24, width: isDouble ? 48 + poleDx : 48, height: 48, rx: 5, fill: 'transparent', class: 'breaker-hit' }, g);
  el('line', { x1: -5, y1: -18, x2: 5, y2: -18, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
  el('line', { x1: -5, y1: 18, x2: 5, y2: 18, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
  const blade = el('line', {
    x1: 0, y1: -18, x2: 0, y2: 18,
    stroke: '#34d399', 'stroke-width': 2.8, 'stroke-linecap': 'round'
  }, g);

  let blade2 = null;
  if (isDouble) {
    el('line', { x1: poleDx - 5, y1: -18, x2: poleDx + 5, y2: -18, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
    el('line', { x1: poleDx - 5, y1: 18, x2: poleDx + 5, y2: 18, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
    blade2 = el('line', {
      x1: poleDx, y1: -18, x2: poleDx, y2: 18,
      stroke: '#34d399', 'stroke-width': 2.8, 'stroke-linecap': 'round'
    }, g);
    // Mechanical gang-link dashed bar tying both poles together
    el('line', {
      x1: 0, y1: 0, x2: poleDx, y2: 0,
      stroke: '#94a3b8', 'stroke-width': 1.5, 'stroke-dasharray': '3 2'
    }, g);
  }

  const badge = el('text', {
    x: -9, y: 4, 'text-anchor': 'end', fill: '#e2e8f0',
    'font-family': 'ui-monospace, monospace', 'font-size': 10, 'font-weight': '700'
  }, g);
  badge.textContent = label;

  if (labelPos === 'top') {
    if (wireNum) {
      el('text', {
        x: 8, y: -28, 'text-anchor': 'start', fill: '#38bdf8',
        'font-family': 'ui-monospace, monospace', 'font-size': 9.2, 'font-weight': '600'
      }, g).textContent = wireNum;
    }
    if (loadTitle) {
      el('text', {
        x: 0, y: -74, 'text-anchor': 'middle', fill: '#cbd5e1',
        'font-family': '-apple-system, sans-serif', 'font-size': 8.8, 'font-weight': '600'
      }, g).textContent = loadTitle;
    }
    if (dwgRef) {
      el('text', {
        x: 0, y: -85, 'text-anchor': 'middle', fill: '#64748b',
        'font-family': 'ui-monospace, monospace', 'font-size': 8
      }, g).textContent = dwgRef;
    }
  } else if (labelPos === 'right') {
    if (wireNum) {
      el('text', {
        x: 8, y: 34, 'text-anchor': 'start', fill: '#38bdf8',
        'font-family': 'ui-monospace, monospace', 'font-size': 9.2, 'font-weight': '600'
      }, g).textContent = wireNum;
    }
    if (loadTitle) {
      el('text', {
        x: 15, y: dwgRef ? -1 : 4, 'text-anchor': 'start', fill: '#cbd5e1',
        'font-family': '-apple-system, sans-serif', 'font-size': 8.8, 'font-weight': '600'
      }, g).textContent = loadTitle;
    }
    if (dwgRef) {
      el('text', {
        x: 15, y: 11, 'text-anchor': 'start', fill: '#64748b',
        'font-family': 'ui-monospace, monospace', 'font-size': 8
      }, g).textContent = dwgRef;
    }
  } else {
    if (wireNum) {
      el('text', {
        x: isDouble ? -6 : 8, y: 34, 'text-anchor': isDouble ? 'end' : 'start', fill: '#38bdf8',
        'font-family': 'ui-monospace, monospace', 'font-size': 9.2, 'font-weight': '600'
      }, g).textContent = wireNum;
    }
    if (isDouble && gndWire) {
      el('text', {
        x: poleDx + 6, y: 34, 'text-anchor': 'start', fill: '#94a3b8',
        'font-family': 'ui-monospace, monospace', 'font-size': 9.2, 'font-weight': '600'
      }, g).textContent = gndWire;
    }
    const centerX = isDouble ? poleDx / 2 : 0;
    if (loadTitle) {
      el('text', {
        x: centerX, y: 78, 'text-anchor': 'middle', fill: '#cbd5e1',
        'font-family': '-apple-system, sans-serif', 'font-size': 8.8, 'font-weight': '600'
      }, g).textContent = loadTitle;
    }
    if (dwgRef) {
      el('text', {
        x: centerX, y: 89, 'text-anchor': 'middle', fill: '#64748b',
        'font-family': 'ui-monospace, monospace', 'font-size': 8
      }, g).textContent = dwgRef;
    }
  }

  if (onToggleBreaker) {
    g.addEventListener('click', (e) => { e.stopPropagation(); onToggleBreaker(id); });
  }
  schematicVisuals.mcbVisuals[id] = { blade, blade2, poleDx, badge, orientation: 'vertical' };
}

export function addDiode(id, x, y, label, dir = 'up', labelPos = 'auto') {
  const compLayer = document.getElementById('layer-components');
  const g = el('g', { transform: `translate(${x}, ${y})` }, compLayer);
  let polyPts = '-7,7 7,7 0,-7';
  let bar = { x1: -7, y1: -8, x2: 7, y2: -8 };
  let lblX = 11, lblY = 4, anchor = 'start';

  if (dir === 'right') {
    polyPts = '-7,-7 -7,7 7,0';
    bar = { x1: 8, y1: -7, x2: 8, y2: 7 };
    lblX = 0; lblY = -12; anchor = 'middle';
  } else if (dir === 'left') {
    polyPts = '7,-7 7,7 -7,0';
    bar = { x1: -8, y1: -7, x2: -8, y2: 7 };
    lblX = 0; lblY = -12; anchor = 'middle';
  }

  if (labelPos === 'left') {
    lblX = -11;
    lblY = 4;
    anchor = 'end';
  }

  const body = el('polygon', { points: polyPts, fill: '#1e293b', stroke: '#94a3b8', 'stroke-width': 1.8 }, g);
  const cathode = el('line', { ...bar, stroke: '#cbd5e1', 'stroke-width': 2.2 }, g);
  el('text', {
    x: lblX, y: lblY, 'text-anchor': anchor, fill: '#94a3b8',
    'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700'
  }, g).textContent = label;
  schematicVisuals.diodeVisuals[id] = { body, cathode };
}

export function addContact(id, x, y, relayLabel, type = 'NO', orientation = 'vertical', isTimed = false, onToggleContactFault = null) {
  const compLayer = document.getElementById('layer-components');
  const g = el('g', { class: onToggleContactFault ? 'interactive-relay' : '', transform: `translate(${x}, ${y})` }, compLayer);

  const aura = el('rect', {
    x: -22, y: -24, width: 44, height: 48, rx: 8,
    fill: 'transparent', stroke: 'transparent', 'stroke-width': 2, opacity: 0
  }, g);

  if (onToggleContactFault) {
    el('rect', { x: -22, y: -24, width: 44, height: 48, rx: 8, fill: 'transparent', class: 'relay-hit' }, g);
    const handleContactInteract = (e) => {
      if (
        document.body.classList.contains('label-edit-mode') ||
        document.body.classList.contains('label-move-mode') ||
        document.body.classList.contains('probe-mode')
      ) return;
      if (e.type === 'contextmenu') e.preventDefault();
      e.stopPropagation();
      onToggleContactFault(relayLabel, e);
    };
    g.addEventListener('click', handleContactInteract);
    g.addEventListener('contextmenu', handleContactInteract);
  }

  if (orientation === 'horizontal') {
    el('circle', { cx: -18, cy: 0, r: 2.8, fill: '#cbd5e1' }, g);
    el('circle', { cx: 18, cy: 0, r: 2.8, fill: '#cbd5e1' }, g);
    if (type === 'NC') {
      el('line', { x1: 18, y1: 0, x2: 18, y2: -9, stroke: '#cbd5e1', 'stroke-width': 2 }, g);
    }
    const blade = el('line', {
      x1: -18, y1: 0, x2: 16, y2: type === 'NC' ? -3 : -13,
      stroke: '#94a3b8', 'stroke-width': 2.8, 'stroke-linecap': 'round'
    }, g);
    const labelEl = el('text', {
      x: 0, y: -16, 'text-anchor': 'middle', fill: '#cbd5e1',
      'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700'
    }, g);
    labelEl.textContent = relayLabel;
    const faultBadge = el('text', {
      x: 0, y: 17, 'text-anchor': 'middle', fill: '#fb923c',
      'font-family': 'ui-monospace, monospace', 'font-size': 8.2, 'font-weight': '800',
      visibility: 'hidden'
    }, g);
    faultBadge.textContent = 'STUCK';
    schematicVisuals.contactVisuals[id] = { blade, labelEl, aura, faultBadge, type, orientation: 'horizontal', isTimed };
    return;
  }

  // Vertical Contact (NO or NC)
  el('circle', { cx: 0, cy: -18, r: 2.8, fill: '#cbd5e1' }, g);
  el('circle', { cx: 0, cy: 18, r: 2.8, fill: '#cbd5e1' }, g);

  // Clear IEC NC stationary contact bracket on top terminal when NC
  if (type === 'NC') {
    el('line', { x1: 0, y1: -18, x2: -8, y2: -18, stroke: '#cbd5e1', 'stroke-width': 2.2 }, g);
    el('line', { x1: -8, y1: -18, x2: -8, y2: -11, stroke: '#cbd5e1', 'stroke-width': 2.2 }, g);
  }

  // Blade pivots at bottom terminal (0, 18) and swings wide open to (13, -15) when open!
  const blade = el('line', {
    x1: 0, y1: 18, x2: type === 'NC' ? -3 : 13, y2: type === 'NC' ? -18 : -15,
    stroke: '#94a3b8', 'stroke-width': 2.8, 'stroke-linecap': 'round'
  }, g);

  if (isTimed) {
    el('path', { d: 'M -12 -6 A 7 7 0 0 0 -12 6', fill: 'none', stroke: '#38bdf8', 'stroke-width': 1.8 }, g);
  }

  const labelEl = el('text', {
    x: 16, y: 4, 'text-anchor': 'start', fill: '#cbd5e1',
    'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700'
  }, g);
  labelEl.textContent = `${relayLabel}${type === 'NC' ? ' (NC)' : ''}`;

  let timerTxt = null;
  if (isTimed) {
    timerTxt = el('text', {
      x: 16, y: 17, 'text-anchor': 'start', fill: '#38bdf8',
      'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700'
    }, g);
    timerTxt.textContent = '30.0s';
  }

  const faultBadge = el('text', {
    x: 16, y: isTimed ? 28 : 16, 'text-anchor': 'start', fill: '#fb923c',
    'font-family': 'ui-monospace, monospace', 'font-size': 8.2, 'font-weight': '800',
    visibility: 'hidden'
  }, g);
  faultBadge.textContent = 'STUCK';

  schematicVisuals.contactVisuals[id] = { blade, labelEl, aura, timerTxt, faultBadge, type, orientation: 'vertical', isTimed };
}

export function addCoil(id, x, y, label, sub = '', onToggleCoilFault = null) {
  const compLayer = document.getElementById('layer-components');
  const g = el('g', { class: onToggleCoilFault ? 'interactive-relay' : '', transform: `translate(${x}, ${y})` }, compLayer);

  if (onToggleCoilFault) {
    el('rect', { x: -26, y: -19, width: 52, height: 38, rx: 6, fill: 'transparent', class: 'relay-hit' }, g);
    g.addEventListener('click', (e) => {
      if (document.body.classList.contains('label-edit-mode') || document.body.classList.contains('label-move-mode')) return;
      e.stopPropagation();
      onToggleCoilFault(id);
    });
  }

  const box = el('rect', {
    x: -22, y: -15, width: 44, height: 30, rx: 5,
    fill: '#0f172a', stroke: '#64748b', 'stroke-width': 2.2
  }, g);
  const txt = el('text', {
    x: 0, y: sub ? -1 : 4, 'text-anchor': 'middle', fill: '#e2e8f0',
    'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700'
  }, g);
  txt.textContent = label;

  if (sub) {
    el('text', {
      x: 0, y: 10, 'text-anchor': 'middle', fill: '#38bdf8',
      'font-family': 'ui-monospace, monospace', 'font-size': 7.5, 'font-weight': '700'
    }, g).textContent = sub;
  }

  const faultBadge = el('text', {
    x: 0, y: 25, 'text-anchor': 'middle', fill: '#f87171',
    'font-family': 'ui-monospace, monospace', 'font-size': 8.2, 'font-weight': '800',
    visibility: 'hidden'
  }, g);
  faultBadge.textContent = 'COIL FAULT';

  schematicVisuals.coilVisuals[id] = { box, txt, faultBadge };
}
