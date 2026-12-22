// =========================================================================
// Main Application Entrypoint & Animation Loop
// =========================================================================
import { evaluateCircuit } from './simulation/solver.js';
import { buildSchematic } from './schematic/builder.js';
import { renderVisuals } from './renderer/visualRenderer.js';
import { setCamera, setupPanZoom, syncAutoFocusUI } from './ui/camera.js';
import { initLabelEditor } from './ui/labelEditor.js';
import { initVoltageProbe, updateVoltageProbeReadout } from './ui/voltageProbe.js';
import {
  populateStepSelector,
  buildMcbControlGrid,
  buildRelayFaultGrid,
  bindUIEvents,
  goToStep,
  toggleBreaker,
  toggleCoilFault,
  toggleContactFault,
  pressSBT,
  releaseSBT,
  pressFBT,
  releaseFBT
} from './ui/controls.js';

let lastTime = performance.now();

function animationLoop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  evaluateCircuit(dt);
  renderVisuals();
  updateVoltageProbeReadout();
  requestAnimationFrame(animationLoop);
}

function initApp() {
  populateStepSelector();
  buildSchematic({
    onToggleBreaker: toggleBreaker,
    onToggleCoilFault: toggleCoilFault,
    onToggleContactFault: toggleContactFault,
    onPressSBT: pressSBT,
    onReleaseSBT: releaseSBT,
    onPressFBT: pressFBT,
    onReleaseFBT: releaseFBT
  });
  initLabelEditor();
  initVoltageProbe();
  buildMcbControlGrid();
  buildRelayFaultGrid();
  setupPanZoom();
  bindUIEvents();
  syncAutoFocusUI();
  setCamera('full');
  goToStep(0);
  lastTime = performance.now();
  requestAnimationFrame(animationLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
