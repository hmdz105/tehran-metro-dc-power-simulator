// =========================================================================
// Central Registry for Live SVG Visual Element References
// =========================================================================

export const schematicVisuals = {
  wireElements: [],
  mcbVisuals: {},
  diodeVisuals: {},
  contactVisuals: {},
  coilVisuals: {},
  sbtVisual: null,
  fbtVisual: null,
  sys1Cfg: null,
  sys2Cfg: null,
  pvlSvgVisual: null,
  dccpSvgVisual: null,
  cab24LoadBoxes: []
};

export function resetSchematicVisuals() {
  schematicVisuals.wireElements.length = 0;
  for (const key of Object.keys(schematicVisuals.mcbVisuals)) delete schematicVisuals.mcbVisuals[key];
  for (const key of Object.keys(schematicVisuals.diodeVisuals)) delete schematicVisuals.diodeVisuals[key];
  for (const key of Object.keys(schematicVisuals.contactVisuals)) delete schematicVisuals.contactVisuals[key];
  for (const key of Object.keys(schematicVisuals.coilVisuals)) delete schematicVisuals.coilVisuals[key];
  schematicVisuals.sbtVisual = null;
  schematicVisuals.fbtVisual = null;
  schematicVisuals.sys1Cfg = null;
  schematicVisuals.sys2Cfg = null;
  schematicVisuals.pvlSvgVisual = null;
  schematicVisuals.dccpSvgVisual = null;
  schematicVisuals.cab24LoadBoxes = [];
}
