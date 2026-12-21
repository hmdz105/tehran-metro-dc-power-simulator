// =========================================================================
// INTERACTIVE DIGITAL MULTIMETER VOLTAGE PROBE
//   Hover any wire in Probe Mode for live voltage-to-GND readout; click a
//   wire to pin the red probe tip there and watch voltage/current update in
//   real time as you operate SBT/FBT, MCBs, faults, or Step/Live playback.
// =========================================================================
import { SVG_NS } from '../state/constants.js';
import { state } from '../state/store.js';
import { schematicVisuals } from '../schematic/registry.js';

const voltageProbeState = {
  active: false,
  hoveredIdx: null,
  pinnedIdx: null,
  pinnedPos: null,
  hoverPos: null,
  markerEl: null,
  highlightedPath: null
};

function getClientToWorldSvgPoint(clientX, clientY) {
  const svg = document.getElementById('schematic-svg');
  const world = document.getElementById('world-group');
  if (!svg || !world || !world.getScreenCTM) return null;
  const ctm = world.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const local = pt.matrixTransform(ctm.inverse());
  return { x: local.x, y: local.y };
}

function ensureProbeMarker() {
  const probeLayer = document.getElementById('layer-probe');
  if (!probeLayer) return null;
  if (voltageProbeState.markerEl && voltageProbeState.markerEl.parentNode === probeLayer) {
    return voltageProbeState.markerEl;
  }

  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('id', 'voltage-probe-marker');
  g.setAttribute('visibility', 'hidden');
  g.setAttribute('pointer-events', 'none');

  const halo = document.createElementNS(SVG_NS, 'circle');
  halo.setAttribute('cx', '0');
  halo.setAttribute('cy', '0');
  halo.setAttribute('r', '10');
  halo.setAttribute('fill', 'rgba(34, 211, 238, 0.25)');
  halo.setAttribute('stroke', '#22d3ee');
  halo.setAttribute('stroke-width', '2');
  g.appendChild(halo);

  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('cx', '0');
  dot.setAttribute('cy', '0');
  dot.setAttribute('r', '3.8');
  dot.setAttribute('fill', '#ef4444');
  dot.setAttribute('stroke', '#ffffff');
  dot.setAttribute('stroke-width', '1.5');
  g.appendChild(dot);

  // Metallic probe needle tip
  const tip = document.createElementNS(SVG_NS, 'line');
  tip.setAttribute('x1', '2');
  tip.setAttribute('y1', '-3');
  tip.setAttribute('x2', '12');
  tip.setAttribute('y2', '-20');
  tip.setAttribute('stroke', '#e2e8f0');
  tip.setAttribute('stroke-width', '2.5');
  tip.setAttribute('stroke-linecap', 'round');
  g.appendChild(tip);

  // Red insulated multimeter probe handle
  const handle = document.createElementNS(SVG_NS, 'line');
  handle.setAttribute('x1', '12');
  handle.setAttribute('y1', '-20');
  handle.setAttribute('x2', '26');
  handle.setAttribute('y2', '-44');
  handle.setAttribute('stroke', '#ef4444');
  handle.setAttribute('stroke-width', '6.5');
  handle.setAttribute('stroke-linecap', 'round');
  g.appendChild(handle);

  const ring = document.createElementNS(SVG_NS, 'line');
  ring.setAttribute('x1', '11');
  ring.setAttribute('y1', '-18');
  ring.setAttribute('x2', '15');
  ring.setAttribute('y2', '-25');
  ring.setAttribute('stroke', '#fca5a5');
  ring.setAttribute('stroke-width', '7.5');
  ring.setAttribute('stroke-linecap', 'round');
  g.appendChild(ring);

  probeLayer.appendChild(g);
  voltageProbeState.markerEl = g;
  return g;
}

function resolveWireProbeReading(wire) {
  if (!wire) return null;
  const meta = wire.probe || { node: wire.isGround ? 'GND' : null, label: wire.isGround ? 'Wire 100 (GND)' : 'Circuit Wire' };
  let voltage = 0.0;
  if (typeof meta.voltageFn === 'function') {
    voltage = meta.voltageFn();
  } else if (meta.node === 'GND') {
    voltage = 0.0;
  } else if (meta.node && state.nodeVoltages && typeof state.nodeVoltages[meta.node] === 'number') {
    voltage = state.nodeVoltages[meta.node];
  } else if (wire.evalFn && wire.evalFn()) {
    voltage = (state.acm1Running || state.acm2Running) ? 114.5 : 110.0;
  }

  let current = null;
  if (meta.branch && state.branchCurrents && typeof state.branchCurrents[meta.branch] === 'number') {
    current = state.branchCurrents[meta.branch];
  }

  let status = 'DE-ENERGIZED (0V)';
  if (typeof meta.statusFn === 'function') {
    status = meta.statusFn();
  } else if (meta.node === 'GND' || wire.isGround) {
    status = 'GND REFERENCE (0V)';
  } else if (voltage >= 112.0) {
    status = 'LIVE · ACM REGULATED';
  } else if (voltage >= 55.0) {
    status = 'LIVE · BATTERY 110V';
  } else if (voltage >= 12.0 && voltage <= 30.0) {
    status = 'LIVE · DCCP1 24VDC';
  } else if (voltage > 0.5) {
    status = 'LOW POTENTIAL';
  }

  return {
    label: meta.label || 'Circuit Wire',
    node: meta.node || '—',
    voltage,
    current,
    status,
    isGround: meta.node === 'GND' || !!wire.isGround
  };
}

function clearWireHighlight() {
  if (voltageProbeState.highlightedPath) {
    voltageProbeState.highlightedPath.classList.remove('wire-probe-selected');
    voltageProbeState.highlightedPath = null;
  }
}

export function setProbeMode(enabled) {
  voltageProbeState.active = !!enabled;
  document.body.classList.toggle('probe-mode', voltageProbeState.active);
  const btn = document.getElementById('cam-probe-btn');
  if (btn) btn.classList.toggle('active', voltageProbeState.active);

  if (!voltageProbeState.active) {
    voltageProbeState.hoveredIdx = null;
    voltageProbeState.hoverPos = null;
    clearWireHighlight();
  }
  updateVoltageProbeReadout();
}

export function unpinVoltageProbe() {
  voltageProbeState.pinnedIdx = null;
  voltageProbeState.pinnedPos = null;
  clearWireHighlight();
  updateVoltageProbeReadout();
}

export function updateVoltageProbeReadout() {
  const hud = document.getElementById('voltage-probe-hud');
  if (!hud) return;

  const activeIdx = voltageProbeState.hoveredIdx !== null
    ? voltageProbeState.hoveredIdx
    : voltageProbeState.pinnedIdx;
  const isPinned = voltageProbeState.pinnedIdx !== null && voltageProbeState.hoveredIdx === null;
  const pos = voltageProbeState.hoveredIdx !== null
    ? voltageProbeState.hoverPos
    : voltageProbeState.pinnedPos;

  const marker = ensureProbeMarker();

  if (!voltageProbeState.active && voltageProbeState.pinnedIdx === null) {
    hud.classList.add('hidden');
    if (marker) marker.setAttribute('visibility', 'hidden');
    clearWireHighlight();
    return;
  }

  hud.classList.remove('hidden');

  const labelEl = document.getElementById('probe-wire-label');
  const voltEl = document.getElementById('probe-voltage-val');
  const metaEl = document.getElementById('probe-meta-line');
  const modeBadge = document.getElementById('probe-mode-badge');
  const unpinBtn = document.getElementById('probe-unpin-btn');

  if (unpinBtn) {
    unpinBtn.classList.toggle('hidden', voltageProbeState.pinnedIdx === null);
  }

  if (activeIdx === null || !schematicVisuals.wireElements[activeIdx]) {
    if (marker) marker.setAttribute('visibility', 'hidden');
    clearWireHighlight();
    if (modeBadge) modeBadge.textContent = 'READY · HOVER OR CLICK WIRE';
    if (labelEl) labelEl.textContent = 'Touch any wire to measure VDC to GND (100)';
    if (voltEl) {
      voltEl.textContent = '—.— V';
      voltEl.style.color = '#94a3b8';
    }
    if (metaEl) metaEl.textContent = 'Click a wire to pin probe · Esc to exit';
    return;
  }

  const wire = schematicVisuals.wireElements[activeIdx];
  const reading = resolveWireProbeReading(wire);

  // Highlight probed wire
  if (voltageProbeState.highlightedPath !== wire.hitPath) {
    clearWireHighlight();
    if (wire.hitPath) {
      wire.hitPath.classList.add('wire-probe-selected');
      voltageProbeState.highlightedPath = wire.hitPath;
    }
  }

  // Position red SVG probe pin on the probed wire point
  if (marker && pos) {
    marker.setAttribute('transform', `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`);
    marker.setAttribute('visibility', 'visible');
  }

  if (modeBadge) {
    modeBadge.textContent = isPinned ? 'PINNED · LIVE' : 'HOVER · CLICK TO PIN';
  }
  if (labelEl) {
    labelEl.textContent = reading.label;
  }
  if (voltEl) {
    voltEl.textContent = `${reading.voltage.toFixed(2)} V`;
    if (reading.isGround) {
      voltEl.style.color = '#94a3b8';
    } else if (reading.voltage >= 112.0) {
      voltEl.style.color = '#34d399';
    } else if (reading.voltage >= 55.0) {
      voltEl.style.color = '#fbbf24';
    } else if (reading.voltage >= 12.0) {
      voltEl.style.color = '#c084fc';
    } else {
      voltEl.style.color = '#64748b';
    }
  }
  if (metaEl) {
    const parts = [reading.status];
    if (reading.current !== null) {
      const absI = Math.abs(reading.current);
      if (absI >= 0.01) {
        const sign = reading.current > 0 ? '+' : '';
        const dirNote = reading.current < -0.1 ? ' (REV CHG)' : '';
        parts.push(`I = ${sign}${reading.current.toFixed(2)} A${dirNote}`);
      } else {
        parts.push('I = 0.00 A');
      }
    }
    metaEl.textContent = parts.join('  ·  ');
  }
}

export function initVoltageProbe() {
  const probeBtn = document.getElementById('cam-probe-btn');
  const unpinBtn = document.getElementById('probe-unpin-btn');
  const closeBtn = document.getElementById('probe-close-btn');
  const probeLayer = document.getElementById('layer-probe');

  if (probeBtn) {
    probeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setProbeMode(!voltageProbeState.active);
    });
  }

  if (unpinBtn) {
    unpinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      unpinVoltageProbe();
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      voltageProbeState.pinnedIdx = null;
      voltageProbeState.pinnedPos = null;
      setProbeMode(false);
    });
  }

  if (probeLayer) {
    probeLayer.addEventListener('mousemove', (e) => {
      if (!voltageProbeState.active) return;
      const target = e.target.closest('.wire-probe-hit');
      if (!target) return;
      const idx = Number(target.getAttribute('data-wire-idx'));
      if (!Number.isNaN(idx)) {
        voltageProbeState.hoveredIdx = idx;
        voltageProbeState.hoverPos = getClientToWorldSvgPoint(e.clientX, e.clientY);
        updateVoltageProbeReadout();
      }
    });

    probeLayer.addEventListener('mouseleave', () => {
      if (voltageProbeState.hoveredIdx !== null) {
        voltageProbeState.hoveredIdx = null;
        voltageProbeState.hoverPos = null;
        updateVoltageProbeReadout();
      }
    });

    probeLayer.addEventListener('mouseout', (e) => {
      if (!voltageProbeState.active) return;
      const rel = e.relatedTarget;
      if (!rel || !rel.closest || !rel.closest('.wire-probe-hit')) {
        voltageProbeState.hoveredIdx = null;
        voltageProbeState.hoverPos = null;
        updateVoltageProbeReadout();
      }
    });

    const handlePin = (clientX, clientY, targetEl) => {
      const idx = Number(targetEl.getAttribute('data-wire-idx'));
      if (Number.isNaN(idx)) return;
      voltageProbeState.pinnedIdx = idx;
      voltageProbeState.pinnedPos = getClientToWorldSvgPoint(clientX, clientY);
      voltageProbeState.hoveredIdx = null;
      voltageProbeState.hoverPos = null;
      updateVoltageProbeReadout();
    };

    probeLayer.addEventListener('mousedown', (e) => {
      if (!voltageProbeState.active) return;
      const target = e.target.closest('.wire-probe-hit');
      if (!target) return;
      e.stopPropagation();
      handlePin(e.clientX, e.clientY, target);
    });

    probeLayer.addEventListener('touchstart', (e) => {
      if (!voltageProbeState.active || e.touches.length !== 1) return;
      const target = e.target.closest('.wire-probe-hit');
      if (!target) return;
      e.stopPropagation();
      e.preventDefault();
      handlePin(e.touches[0].clientX, e.touches[0].clientY, target);
    }, { passive: false });
  }

  // Keyboard shortcuts: 'P' toggles Probe Mode, 'Escape' exits Probe Mode
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      setProbeMode(!voltageProbeState.active);
    } else if (e.key === 'Escape' && (voltageProbeState.active || voltageProbeState.pinnedIdx !== null)) {
      voltageProbeState.pinnedIdx = null;
      voltageProbeState.pinnedPos = null;
      setProbeMode(false);
    }
  });
}
