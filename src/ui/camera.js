// =========================================================================
// Camera Pan, Zoom, Touch Pinch & Auto-Focus Lock Controller
// =========================================================================
import { state } from '../state/store.js';

const CAMERA_PRESETS = {
  full: { x: 0, y: 0, scale: 1 },
  core: { x: -2100, y: -35, scale: 1.32 },
  startup: { x: -2780, y: -380, scale: 1.68 },
  shutdown: { x: -2000, y: -1240, scale: 1.9 }
};

let cam = { x: 0, y: 0, scale: 1 };
let isPanning = false;
let panStart = { x: 0, y: 0 };
let pinchStartDist = 0;
let pinchStartScale = 1;

export function applyCameraTransform() {
  const wg = document.getElementById('world-group');
  if (wg) {
    wg.setAttribute('transform', `translate(${cam.x.toFixed(1)}, ${cam.y.toFixed(1)}) scale(${cam.scale.toFixed(3)})`);
  }
}

export function setCamera(preset) {
  const target = CAMERA_PRESETS[preset];
  if (target) {
    cam = { ...target };
  }
  applyCameraTransform();
  ['full', 'core', 'startup', 'shutdown'].forEach(p => {
    const btn = document.getElementById('cam-' + p);
    if (btn) btn.classList.toggle('active', p === preset);
  });
}

export function zoomBy(factor) {
  const cx = 2570;
  const cy = 680;
  const newScale = Math.max(0.65, Math.min(33.5, cam.scale * factor));
  cam.x = cx - (cx - cam.x) * (newScale / cam.scale);
  cam.y = cy - (cy - cam.y) * (newScale / cam.scale);
  cam.scale = newScale;
  applyCameraTransform();
}

export function syncAutoFocusUI() {
  const chk = document.getElementById('chk-autocam');
  if (chk) chk.checked = state.autoCamera;

  const camBtn = document.getElementById('cam-focus-btn');
  if (camBtn) {
    if (state.autoCamera) {
      camBtn.textContent = '🎯 Auto-Focus';
      camBtn.classList.add('active');
      camBtn.classList.remove('locked');
    } else {
      camBtn.textContent = '🔒 View Locked';
      camBtn.classList.remove('active');
      camBtn.classList.add('locked');
    }
  }

  const cleanBtn = document.getElementById('clean-focus-btn');
  if (cleanBtn) {
    if (state.autoCamera) {
      cleanBtn.classList.remove('amber');
      cleanBtn.innerHTML = '<svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="3"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>';
    } else {
      cleanBtn.classList.add('amber');
      cleanBtn.innerHTML = '<svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.1"><rect x="5" y="11" width="14" height="10" rx="2"/><path stroke-linecap="round" stroke-linejoin="round" d="M8 11V7a4 4 0 018 0v4"/></svg>';
    }
  }
}

export function toggleAutoFocus(forceVal) {
  state.autoCamera = typeof forceVal === 'boolean' ? forceVal : !state.autoCamera;
  syncAutoFocusUI();
}

export function setupPanZoom() {
  const vp = document.getElementById('viewport');
  const svg = document.getElementById('schematic-svg');
  if (!vp || !svg) return;

  vp.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 5140;
    const svgY = ((e.clientY - rect.top) / rect.height) * 1360;
    const newScale = Math.max(0.65, Math.min(33.5, cam.scale * factor));
    cam.x = svgX - (svgX - cam.x) * (newScale / cam.scale);
    cam.y = svgY - (svgY - cam.y) * (newScale / cam.scale);
    cam.scale = newScale;
    applyCameraTransform();
  }, { passive: false });

  vp.addEventListener('mousedown', e => {
    if (e.target.closest('.interactive-breaker') || e.target.closest('.interactive-btn') || e.target.closest('#label-editor-popover') || e.target.closest('#voltage-probe-hud')) return;
    if (document.body.classList.contains('probe-mode') && e.target.closest('.wire-probe-hit')) return;
    if ((document.body.classList.contains('label-edit-mode') || document.body.classList.contains('label-move-mode')) && e.target.closest('text.editable-label')) return;
    isPanning = true;
    panStart = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('mousemove', e => {
    if (!isPanning) return;
    const rect = svg.getBoundingClientRect();
    cam.x += (e.clientX - panStart.x) * (5140 / rect.width);
    cam.y += (e.clientY - panStart.y) * (1360 / rect.height);
    panStart = { x: e.clientX, y: e.clientY };
    applyCameraTransform();
  });

  window.addEventListener('mouseup', () => { isPanning = false; });

  // Mobile 1-finger pan & 2-finger pinch-to-zoom
  vp.addEventListener('touchstart', e => {
    if (e.target.closest('.interactive-breaker') || e.target.closest('.interactive-btn') || e.target.closest('#label-editor-popover') || e.target.closest('#voltage-probe-hud')) return;
    if (document.body.classList.contains('probe-mode') && e.target.closest('.wire-probe-hit')) return;
    if ((document.body.classList.contains('label-edit-mode') || document.body.classList.contains('label-move-mode')) && e.target.closest('text.editable-label')) return;
    if (e.touches.length === 1) {
      isPanning = true;
      panStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if (e.touches.length === 2) {
      isPanning = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDist = Math.hypot(dx, dy);
      pinchStartScale = cam.scale;
    }
  }, { passive: true });

  vp.addEventListener('touchmove', e => {
    const rect = svg.getBoundingClientRect();
    if (e.touches.length === 1 && isPanning) {
      cam.x += (e.touches[0].clientX - panStart.x) * (5140 / rect.width);
      cam.y += (e.touches[0].clientY - panStart.y) * (1360 / rect.height);
      panStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      applyCameraTransform();
    } else if (e.touches.length === 2 && pinchStartDist > 10) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const midX = ((e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left) / rect.width * 5140;
      const midY = ((e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top) / rect.height * 1360;
      const newScale = Math.max(0.65, Math.min(33.5, pinchStartScale * (dist / pinchStartDist)));
      cam.x = midX - (midX - cam.x) * (newScale / cam.scale);
      cam.y = midY - (midY - cam.y) * (newScale / cam.scale);
      cam.scale = newScale;
      applyCameraTransform();
    }
  }, { passive: true });

  vp.addEventListener('touchend', () => {
    isPanning = false;
    pinchStartDist = 0;
  });
}
