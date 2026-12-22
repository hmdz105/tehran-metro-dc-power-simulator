// =========================================================================
// Editable Schematic Labels with Offline localStorage Persistence
// =========================================================================
import { SVG_NS } from '../state/constants.js';
import { schematicVisuals } from '../schematic/registry.js';

const STORAGE_KEY = 'dkz11a_custom_labels_v1';
const POS_STORAGE_KEY = 'dkz11a_custom_label_positions_v1';

let editMode = false;
let moveMode = false;
let activeLabelEl = null;
let dragState = null;
const labelRegistry = new Map(); // key -> SVGTextElement

function getLabelText(node) {
  if (!node) return '';
  if (typeof node.dataset.labelText === 'string') return node.dataset.labelText;
  const tspans = node.querySelectorAll ? node.querySelectorAll('tspan') : [];
  if (tspans.length > 0) {
    return Array.from(tspans, t => t.textContent || '').join('\n');
  }
  return node.textContent || '';
}

function setLabelText(node, rawText) {
  if (!node) return;
  const normalized = String(rawText ?? '').replace(/\r\n?/g, '\n');
  node.dataset.labelText = normalized;
  const lines = normalized.split('\n');
  if (lines.length <= 1) {
    node.textContent = normalized;
    return;
  }
  node.textContent = '';
  const xAttr = node.getAttribute('x') ?? '0';
  lines.forEach((line, idx) => {
    const tspan = document.createElementNS(SVG_NS, 'tspan');
    tspan.setAttribute('x', xAttr);
    tspan.setAttribute('dy', idx === 0 ? '0' : '1.2em');
    tspan.textContent = line;
    node.appendChild(tspan);
  });
}

function getDynamicTextNodes() {
  const dyn = new Set();
  const { contactVisuals, coilVisuals, sys1Cfg, sys2Cfg, pvlSvgVisual, dccpSvgVisual } = schematicVisuals;
  Object.values(contactVisuals || {}).forEach(v => {
    if (v && v.timerTxt) dyn.add(v.timerTxt);
    if (v && v.faultBadge) dyn.add(v.faultBadge);
  });
  Object.values(coilVisuals || {}).forEach(v => {
    if (v && v.faultBadge) dyn.add(v.faultBadge);
  });
  [sys1Cfg, sys2Cfg].forEach(cfg => {
    if (!cfg) return;
    if (cfg.batChargeEl) dyn.add(cfg.batChargeEl);
    if (cfg.acmStatusEl) dyn.add(cfg.acmStatusEl);
    if (cfg.dxStatusEl) dyn.add(cfg.dxStatusEl);
    if (cfg.vcuStatusEl) dyn.add(cfg.vcuStatusEl);
  });
  if (pvlSvgVisual && pvlSvgVisual.readout) dyn.add(pvlSvgVisual.readout);
  if (dccpSvgVisual && dccpSvgVisual.status) dyn.add(dccpSvgVisual.status);
  return dyn;
}

function readJsonScript(id) {
  try {
    const tag = document.getElementById(id);
    if (!tag || !tag.textContent) return {};
    const parsed = JSON.parse(tag.textContent);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readLocalJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalJson(key, mapObj) {
  try {
    if (Object.keys(mapObj).length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(mapObj));
    }
    return true;
  } catch {
    return false;
  }
}

export function loadEmbeddedLabels() { return readJsonScript('embedded-custom-labels'); }
export function loadEmbeddedPositions() { return readJsonScript('embedded-custom-label-positions'); }
export function loadSavedLabels() { return readLocalJson(STORAGE_KEY); }
export function loadSavedPositions() { return readLocalJson(POS_STORAGE_KEY); }
export function persistLabels(mapObj) { return writeLocalJson(STORAGE_KEY, mapObj); }
export function persistPositions(mapObj) { return writeLocalJson(POS_STORAGE_KEY, mapObj); }

function applyLabelPosition(node, dx, dy) {
  const rx = Math.round(dx * 10) / 10;
  const ry = Math.round(dy * 10) / 10;
  if (rx === 0 && ry === 0) {
    node.removeAttribute('transform');
    delete node.dataset.dx;
    delete node.dataset.dy;
  } else {
    node.setAttribute('transform', `translate(${rx}, ${ry})`);
    node.dataset.dx = String(rx);
    node.dataset.dy = String(ry);
  }
}

function collectCurrentOverrides() {
  const overrides = {};
  labelRegistry.forEach((node, key) => {
    const def = node.dataset.defaultText || '';
    const cur = getLabelText(node);
    if (cur !== def) {
      overrides[key] = cur;
    }
  });
  return overrides;
}

function collectCurrentPositions() {
  const positions = {};
  labelRegistry.forEach((node, key) => {
    const dx = parseFloat(node.dataset.dx || '0') || 0;
    const dy = parseFloat(node.dataset.dy || '0') || 0;
    if (dx !== 0 || dy !== 0) {
      positions[key] = [dx, dy];
    }
  });
  return positions;
}

function showStatusFlash(msg) {
  const saveBtn = document.getElementById('cam-save-labels-btn');
  if (!saveBtn) return;
  const prev = saveBtn.dataset.baseLabel || '💾 Save';
  saveBtn.textContent = msg;
  clearTimeout(saveBtn._flashTimer);
  saveBtn._flashTimer = setTimeout(() => {
    saveBtn.textContent = prev;
  }, 1400);
}

export function saveAllLabels() {
  const ok1 = persistLabels(collectCurrentOverrides());
  const ok2 = persistPositions(collectCurrentPositions());
  showStatusFlash((ok1 && ok2) ? '✓ Saved' : '⚠ Error');
}

function setEmbeddedJson(docClone, id, obj) {
  let tag = docClone.querySelector(`#${id}`);
  if (!tag) {
    tag = document.createElement('script');
    tag.id = id;
    tag.type = 'application/json';
    const head = docClone.querySelector('head');
    if (head) head.appendChild(tag);
  }
  tag.textContent = JSON.stringify(obj).replace(/<\//g, '<\\/');
}

export function downloadEditedHtml() {
  const overrides = collectCurrentOverrides();
  const positions = collectCurrentPositions();
  persistLabels(overrides);
  persistPositions(positions);

  const docClone = document.documentElement.cloneNode(true);
  const bodyClone = docClone.querySelector('body');
  if (bodyClone) bodyClone.classList.remove('label-edit-mode', 'label-move-mode');

  // Reset transient edit UI state in cloned DOM
  const pop = docClone.querySelector('#label-editor-popover');
  if (pop) pop.classList.add('hidden');
  const editBtn = docClone.querySelector('#cam-edit-labels-btn');
  if (editBtn) {
    editBtn.classList.remove('active');
    editBtn.textContent = '✏️ Edit Labels';
  }
  const moveBtn = docClone.querySelector('#cam-move-labels-btn');
  if (moveBtn) {
    moveBtn.classList.remove('active');
    moveBtn.textContent = '✥ Edit Positions';
  }
  ['#cam-save-labels-btn', '#cam-download-html-btn', '#cam-reset-labels-btn'].forEach(sel => {
    const el = docClone.querySelector(sel);
    if (el) el.classList.add('hidden');
  });

  // Clear dynamically built SVG layers so buildSchematic() recreates them cleanly on open
  ['#layer-wires-base', '#layer-wires-flow', '#layer-connectors', '#layer-components', '#layer-probe'].forEach(sel => {
    const layer = docClone.querySelector(sel);
    if (layer) layer.innerHTML = '';
  });

  // Restore static SVG text nodes to factory defaults so Reset still works in the downloaded copy
  docClone.querySelectorAll('#world-group text[data-default-text]').forEach(t => {
    t.textContent = t.getAttribute('data-default-text') || '';
    t.removeAttribute('data-label-key');
    t.removeAttribute('data-default-text');
    t.removeAttribute('data-label-text');
    t.removeAttribute('data-dx');
    t.removeAttribute('data-dy');
    t.removeAttribute('transform');
    t.classList.remove('editable-label', 'label-customized', 'label-editing-active', 'label-dragging-active');
  });

  // Embed current custom label texts & positions as portable JSON inside the HTML
  setEmbeddedJson(docClone, 'embedded-custom-labels', overrides);
  setEmbeddedJson(docClone, 'embedded-custom-label-positions', positions);

  const htmlText = `<!DOCTYPE html>\n${docClone.outerHTML}`;
  const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tehran-metro-dc-simulator-edited.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showStatusFlash('⬇ Downloaded');
}

export function resetAllLabels() {
  labelRegistry.forEach((node) => {
    setLabelText(node, node.dataset.defaultText || '');
    node.classList.remove('label-customized');
    applyLabelPosition(node, 0, 0);
  });
  persistLabels({});
  persistPositions({});
  closePopover();
  showStatusFlash('↺ Reset');
}

function closePopover() {
  const pop = document.getElementById('label-editor-popover');
  if (pop) pop.classList.add('hidden');
  if (activeLabelEl) {
    activeLabelEl.classList.remove('label-editing-active');
    activeLabelEl = null;
  }
}

function commitPopover() {
  const input = document.getElementById('label-editor-input');
  if (!activeLabelEl || !input) return;
  const nextVal = input.value.replace(/\r\n?/g, '\n');
  setLabelText(activeLabelEl, nextVal);
  const isCustom = nextVal !== (activeLabelEl.dataset.defaultText || '');
  activeLabelEl.classList.toggle('label-customized', isCustom);
  saveAllLabels();
  closePopover();
}

function resetSingleLabel() {
  if (!activeLabelEl) return;
  const def = activeLabelEl.dataset.defaultText || '';
  setLabelText(activeLabelEl, def);
  activeLabelEl.classList.remove('label-customized');
  applyLabelPosition(activeLabelEl, 0, 0);
  saveAllLabels();
  closePopover();
}

function openPopoverFor(textEl) {
  const pop = document.getElementById('label-editor-popover');
  const input = document.getElementById('label-editor-input');
  const vp = document.getElementById('viewport');
  if (!pop || !input || !vp) return;

  if (activeLabelEl) activeLabelEl.classList.remove('label-editing-active');
  activeLabelEl = textEl;
  activeLabelEl.classList.add('label-editing-active');

  input.value = getLabelText(textEl);
  pop.classList.remove('hidden');

  const vpRect = vp.getBoundingClientRect();
  const elRect = textEl.getBoundingClientRect();
  const popW = pop.offsetWidth || 250;
  const popH = pop.offsetHeight || 44;

  let left = elRect.left - vpRect.left + elRect.width / 2 - popW / 2;
  let top = elRect.top - vpRect.top - popH - 10;
  if (top < 52) top = elRect.bottom - vpRect.top + 10;

  left = Math.max(10, Math.min(vpRect.width - popW - 10, left));
  top = Math.max(52, Math.min(vpRect.height - popH - 10, top));

  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;

  input.focus();
  input.select();
}

function syncToolbarButtons() {
  const editBtn = document.getElementById('cam-edit-labels-btn');
  const moveBtn = document.getElementById('cam-move-labels-btn');
  const saveBtn = document.getElementById('cam-save-labels-btn');
  const dlBtn = document.getElementById('cam-download-html-btn');
  const resetBtn = document.getElementById('cam-reset-labels-btn');
  const anyActive = editMode || moveMode;

  document.body.classList.toggle('label-edit-mode', editMode);
  document.body.classList.toggle('label-move-mode', moveMode);

  if (editBtn) {
    editBtn.classList.toggle('active', editMode);
    editBtn.textContent = editMode ? '✏️ Editing Labels' : '✏️ Edit Labels';
  }
  if (moveBtn) {
    moveBtn.classList.toggle('active', moveMode);
    moveBtn.textContent = moveMode ? '✥ Moving Labels' : '✥ Edit Positions';
  }
  if (saveBtn) saveBtn.classList.toggle('hidden', !anyActive);
  if (dlBtn) dlBtn.classList.toggle('hidden', !anyActive);
  if (resetBtn) resetBtn.classList.toggle('hidden', !anyActive);
}

export function toggleLabelEditMode(forceVal) {
  editMode = typeof forceVal === 'boolean' ? forceVal : !editMode;
  if (editMode) moveMode = false;
  if (!editMode) closePopover();
  syncToolbarButtons();
}

export function toggleLabelMoveMode(forceVal) {
  moveMode = typeof forceVal === 'boolean' ? forceVal : !moveMode;
  if (moveMode) {
    editMode = false;
    closePopover();
  }
  syncToolbarButtons();
}

function clientToParentLocal(svg, textEl, clientX, clientY) {
  const parent = textEl.parentNode;
  if (!svg || !parent || typeof parent.getScreenCTM !== 'function') return null;
  const ctm = parent.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  return pt.matrixTransform(ctm.inverse());
}

function startLabelDrag(textEl, clientX, clientY) {
  const svg = document.getElementById('schematic-svg');
  const startLocal = clientToParentLocal(svg, textEl, clientX, clientY);
  if (!startLocal) return;
  dragState = {
    svg,
    node: textEl,
    startLocal,
    startDx: parseFloat(textEl.dataset.dx || '0') || 0,
    startDy: parseFloat(textEl.dataset.dy || '0') || 0,
    moved: false
  };
  textEl.classList.add('label-dragging-active');
}

function moveLabelDrag(clientX, clientY) {
  if (!dragState) return;
  const curLocal = clientToParentLocal(dragState.svg, dragState.node, clientX, clientY);
  if (!curLocal) return;
  const dx = dragState.startDx + (curLocal.x - dragState.startLocal.x);
  const dy = dragState.startDy + (curLocal.y - dragState.startLocal.y);
  applyLabelPosition(dragState.node, dx, dy);
  dragState.moved = true;
}

function endLabelDrag() {
  if (!dragState) return;
  dragState.node.classList.remove('label-dragging-active');
  const didMove = dragState.moved;
  dragState = null;
  if (didMove) saveAllLabels();
}

export function initLabelEditor() {
  const world = document.getElementById('world-group');
  if (!world) return;

  labelRegistry.clear();
  const dynamicNodes = getDynamicTextNodes();
  const saved = { ...loadEmbeddedLabels(), ...loadSavedLabels() };
  const savedPos = { ...loadEmbeddedPositions(), ...loadSavedPositions() };

  const textNodes = world.querySelectorAll('text');
  let idx = 0;
  textNodes.forEach((node) => {
    if (dynamicNodes.has(node)) return;
    const key = `L_${idx++}`;
    const defaultText = node.textContent || '';
    node.dataset.labelKey = key;
    node.dataset.defaultText = defaultText;
    node.classList.add('editable-label');
    labelRegistry.set(key, node);

    if (Object.prototype.hasOwnProperty.call(saved, key)) {
      setLabelText(node, saved[key]);
      if (saved[key] !== defaultText) {
        node.classList.add('label-customized');
      }
    }
    if (Array.isArray(savedPos[key]) && savedPos[key].length === 2) {
      applyLabelPosition(node, Number(savedPos[key][0]) || 0, Number(savedPos[key][1]) || 0);
    }
  });

  // Capture-phase click intercepts label clicks in Edit or Move Mode before MCB/button handlers
  world.addEventListener('click', (e) => {
    if (!editMode && !moveMode) return;
    const target = e.target && e.target.closest ? e.target.closest('text.editable-label') : null;
    if (!target) return;
    e.stopPropagation();
    e.preventDefault();
    if (editMode) openPopoverFor(target);
  }, true);

  // Drag-and-drop label positioning in Move Mode (mouse & touch)
  world.addEventListener('mousedown', (e) => {
    if (!moveMode || e.button !== 0) return;
    const target = e.target && e.target.closest ? e.target.closest('text.editable-label') : null;
    if (!target) return;
    e.stopPropagation();
    e.preventDefault();
    startLabelDrag(target, e.clientX, e.clientY);
  }, true);

  window.addEventListener('mousemove', (e) => {
    if (!dragState) return;
    e.preventDefault();
    moveLabelDrag(e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', () => {
    if (dragState) endLabelDrag();
  });

  world.addEventListener('touchstart', (e) => {
    if (!moveMode || e.touches.length !== 1) return;
    const target = e.target && e.target.closest ? e.target.closest('text.editable-label') : null;
    if (!target) return;
    e.stopPropagation();
    e.preventDefault();
    startLabelDrag(target, e.touches[0].clientX, e.touches[0].clientY);
  }, { capture: true, passive: false });

  window.addEventListener('touchmove', (e) => {
    if (!dragState || e.touches.length !== 1) return;
    e.preventDefault();
    moveLabelDrag(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });

  window.addEventListener('touchend', () => {
    if (dragState) endLabelDrag();
  });

  // Double-click any editable label to edit text even outside Edit Mode
  world.addEventListener('dblclick', (e) => {
    if (moveMode) return;
    const target = e.target && e.target.closest ? e.target.closest('text.editable-label') : null;
    if (!target) return;
    e.stopPropagation();
    e.preventDefault();
    openPopoverFor(target);
  }, true);

  // Wire toolbar buttons
  const editBtn = document.getElementById('cam-edit-labels-btn');
  if (editBtn) editBtn.addEventListener('click', () => toggleLabelEditMode());

  const moveBtn = document.getElementById('cam-move-labels-btn');
  if (moveBtn) moveBtn.addEventListener('click', () => toggleLabelMoveMode());

  const saveBtn = document.getElementById('cam-save-labels-btn');
  if (saveBtn) {
    saveBtn.dataset.baseLabel = '💾 Save';
    saveBtn.addEventListener('click', () => saveAllLabels());
  }

  const dlBtn = document.getElementById('cam-download-html-btn');
  if (dlBtn) dlBtn.addEventListener('click', () => downloadEditedHtml());

  const resetBtn = document.getElementById('cam-reset-labels-btn');
  if (resetBtn) resetBtn.addEventListener('click', () => resetAllLabels());

  // Wire popover controls
  const input = document.getElementById('label-editor-input');
  const applyBtn = document.getElementById('label-editor-apply');
  const resetOneBtn = document.getElementById('label-editor-reset-one');
  const cancelBtn = document.getElementById('label-editor-cancel');

  if (applyBtn) applyBtn.addEventListener('click', commitPopover);
  if (resetOneBtn) resetOneBtn.addEventListener('click', resetSingleLabel);
  if (cancelBtn) cancelBtn.addEventListener('click', closePopover);
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commitPopover();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closePopover();
      }
    });
  }

  // Click outside popover closes it
  document.addEventListener('mousedown', (e) => {
    const pop = document.getElementById('label-editor-popover');
    if (!pop || pop.classList.contains('hidden')) return;
    if (pop.contains(e.target)) return;
    if (e.target && e.target.closest && e.target.closest('text.editable-label')) return;
    closePopover();
  });
}
