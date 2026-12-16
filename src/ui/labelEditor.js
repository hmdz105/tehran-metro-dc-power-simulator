// =========================================================================
// Editable Schematic Labels with Offline localStorage Persistence
// =========================================================================
import { schematicVisuals } from '../schematic/registry.js';

const STORAGE_KEY = 'dkz11a_custom_labels_v1';

let editMode = false;
let activeLabelEl = null;
const labelRegistry = new Map(); // key -> SVGTextElement

function getDynamicTextNodes() {
  const dyn = new Set();
  const { contactVisuals, sys1Cfg, sys2Cfg, pvlSvgVisual, dccpSvgVisual } = schematicVisuals;
  Object.values(contactVisuals || {}).forEach(v => { if (v && v.timerTxt) dyn.add(v.timerTxt); });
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

export function loadEmbeddedLabels() {
  try {
    const tag = document.getElementById('embedded-custom-labels');
    if (!tag || !tag.textContent) return {};
    const parsed = JSON.parse(tag.textContent);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadSavedLabels() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function persistLabels(mapObj) {
  try {
    if (Object.keys(mapObj).length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mapObj));
    }
    return true;
  } catch {
    return false;
  }
}

function collectCurrentOverrides() {
  const overrides = {};
  labelRegistry.forEach((node, key) => {
    const def = node.dataset.defaultText || '';
    const cur = node.textContent || '';
    if (cur !== def) {
      overrides[key] = cur;
    }
  });
  return overrides;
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
  const overrides = collectCurrentOverrides();
  const ok = persistLabels(overrides);
  showStatusFlash(ok ? '✓ Saved' : '⚠ Error');
}

export function downloadEditedHtml() {
  const overrides = collectCurrentOverrides();
  persistLabels(overrides);

  const docClone = document.documentElement.cloneNode(true);
  const bodyClone = docClone.querySelector('body');
  if (bodyClone) bodyClone.classList.remove('label-edit-mode');

  // Reset transient edit UI state in cloned DOM
  const pop = docClone.querySelector('#label-editor-popover');
  if (pop) pop.classList.add('hidden');
  const editBtn = docClone.querySelector('#cam-edit-labels-btn');
  if (editBtn) {
    editBtn.classList.remove('active');
    editBtn.textContent = '✏️ Edit Labels';
  }
  ['#cam-save-labels-btn', '#cam-download-html-btn', '#cam-reset-labels-btn'].forEach(sel => {
    const el = docClone.querySelector(sel);
    if (el) el.classList.add('hidden');
  });

  // Clear dynamically built SVG layers so buildSchematic() recreates them cleanly on open
  ['#layer-wires-base', '#layer-wires-flow', '#layer-connectors', '#layer-components'].forEach(sel => {
    const layer = docClone.querySelector(sel);
    if (layer) layer.innerHTML = '';
  });

  // Restore static SVG text nodes to factory defaults so Reset still works in the downloaded copy
  docClone.querySelectorAll('#world-group text[data-default-text]').forEach(t => {
    t.textContent = t.getAttribute('data-default-text') || '';
    t.removeAttribute('data-label-key');
    t.removeAttribute('data-default-text');
    t.classList.remove('editable-label', 'label-customized', 'label-editing-active');
  });

  // Embed current custom label overrides as portable JSON inside the HTML
  let jsonTag = docClone.querySelector('#embedded-custom-labels');
  if (!jsonTag) {
    jsonTag = document.createElement('script');
    jsonTag.id = 'embedded-custom-labels';
    jsonTag.type = 'application/json';
    const head = docClone.querySelector('head');
    if (head) head.appendChild(jsonTag);
  }
  jsonTag.textContent = JSON.stringify(overrides).replace(/<\//g, '<\\/');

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
    node.textContent = node.dataset.defaultText || '';
    node.classList.remove('label-customized');
  });
  persistLabels({});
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
  const nextVal = input.value;
  activeLabelEl.textContent = nextVal;
  const isCustom = nextVal !== (activeLabelEl.dataset.defaultText || '');
  activeLabelEl.classList.toggle('label-customized', isCustom);
  saveAllLabels();
  closePopover();
}

function resetSingleLabel() {
  if (!activeLabelEl) return;
  const def = activeLabelEl.dataset.defaultText || '';
  activeLabelEl.textContent = def;
  activeLabelEl.classList.remove('label-customized');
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

  input.value = textEl.textContent || '';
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

export function toggleLabelEditMode(forceVal) {
  editMode = typeof forceVal === 'boolean' ? forceVal : !editMode;
  document.body.classList.toggle('label-edit-mode', editMode);

  const btn = document.getElementById('cam-edit-labels-btn');
  const saveBtn = document.getElementById('cam-save-labels-btn');
  const dlBtn = document.getElementById('cam-download-html-btn');
  const resetBtn = document.getElementById('cam-reset-labels-btn');

  if (btn) {
    btn.classList.toggle('active', editMode);
    btn.textContent = editMode ? '✏️ Editing Labels' : '✏️ Edit Labels';
  }
  if (saveBtn) saveBtn.classList.toggle('hidden', !editMode);
  if (dlBtn) dlBtn.classList.toggle('hidden', !editMode);
  if (resetBtn) resetBtn.classList.toggle('hidden', !editMode);

  if (!editMode) closePopover();
}

export function initLabelEditor() {
  const world = document.getElementById('world-group');
  if (!world) return;

  labelRegistry.clear();
  const dynamicNodes = getDynamicTextNodes();
  const saved = { ...loadEmbeddedLabels(), ...loadSavedLabels() };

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
      node.textContent = saved[key];
      if (saved[key] !== defaultText) {
        node.classList.add('label-customized');
      }
    }
  });

  // Capture-phase click intercepts label clicks in Edit Mode before MCB/button handlers
  world.addEventListener('click', (e) => {
    if (!editMode) return;
    const target = e.target && e.target.closest ? e.target.closest('text.editable-label') : null;
    if (!target) return;
    e.stopPropagation();
    e.preventDefault();
    openPopoverFor(target);
  }, true);

  // Double-click any editable label to edit even outside Edit Mode
  world.addEventListener('dblclick', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('text.editable-label') : null;
    if (!target) return;
    e.stopPropagation();
    e.preventDefault();
    openPopoverFor(target);
  }, true);

  // Wire toolbar buttons
  const editBtn = document.getElementById('cam-edit-labels-btn');
  if (editBtn) editBtn.addEventListener('click', () => toggleLabelEditMode());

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
      if (e.key === 'Enter') { e.preventDefault(); commitPopover(); }
      else if (e.key === 'Escape') { e.preventDefault(); closePopover(); }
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
