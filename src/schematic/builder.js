// =========================================================================
// SECTION 4: ZERO-OVERLAP ORTHOGONAL SVG SCHEMATIC BUILDER
// =========================================================================
import { BUS_Y } from '../state/constants.js';
import { state } from '../state/store.js';
import { schematicVisuals, resetSchematicVisuals } from './registry.js';
import {
  el,
  addWire,
  addArcBridge,
  addGround100,
  addMCB,
  addDiode,
  addContact,
  addCoil
} from './primitives.js';
import {
  M1_M2_BANK,
  MA_BANK,
  T1_T2_BANK,
  MC1_MC2_BANK,
  CAB_24V_BRANCHES
} from './data/consumerBanks.js';
import { createSys1Config, createSys2Config } from './data/coreSystems.js';

const ACM_COLOR_THRESHOLD_V = 112.0; // >= 112V (ACM ~114V) -> green; 110V (Battery) -> orange
const dcColor = null; // Auto-resolved per wire from each wire's own probed node voltage
const dcBranchColor = () => ((state.nodeVoltages && state.nodeVoltages.w110) || 0) >= ACM_COLOR_THRESHOLD_V ? '#34d399' : '#fbbf24';

const FLOW_MIN_A = 1e-4; // 0.1 mA minimum real current to animate flow
const branchI = (id) => (state.branchCurrents && state.branchCurrents[id]) || 0;
const hasBranchFlow = (id) => Math.abs(branchI(id)) > FLOW_MIN_A;
const sumBranchFlow = (...ids) => {
  let total = 0;
  for (let i = 0; i < ids.length; i++) total += Math.abs(branchI(ids[i]));
  return total > FLOW_MIN_A;
};

function buildTrainBuses(compLayer, connLayer, sbtOutX, fbtOutX) {
  // Rightmost connection X of each bus in Mc1/Mc2 (last car on right)
  const xBus110End = MC1_MC2_BANK.xFeed; // 3979 (Mc1/Mc2 110V consumer bank drop)
  const xBus121End = 3480;               // SBT pushbutton input
  const xBus123End = fbtOutX;            // 3538 (FBT pushbutton output)

  // Bus 123 (Shutdown): FBT output (3538) -> KC6 (2980) -> KC5 (2205) -> open left stub (50)
  const xKc6Bus123 = 2580 + 400; // 2980
  const xKc5Bus123 = 1805 + 400; // 2205
  const probeBus123 = { node: 'w123', label: 'Train Bus 123 (FBT Shutdown)' };
  addWire([[xBus123End, BUS_Y[123]], [xKc6Bus123, BUS_Y[123]]], {
    evalFn: () => state.nodes.w123,
    flowFn: () => sumBranchFlow('COIL_KC5', 'COIL_KC6'),
    colorFn: () => '#ef4444',
    probe: probeBus123
  });
  addWire([[xKc6Bus123, BUS_Y[123]], [xKc5Bus123, BUS_Y[123]]], {
    evalFn: () => state.nodes.w123,
    flowFn: () => hasBranchFlow('COIL_KC5'),
    colorFn: () => '#ef4444',
    probe: probeBus123
  });
  addWire([[xKc5Bus123, BUS_Y[123]], [50, BUS_Y[123]]], {
    evalFn: () => state.nodes.w123,
    flowFn: () => false, // Open left stub (no grounded load left of KC5)
    colorFn: () => '#ef4444',
    probe: probeBus123
  });
  [55, 620, 1260, 3400].forEach(lx => {
    el('text', {
      x: lx, y: BUS_Y[123] - 5, fill: '#94a3b8',
      'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700'
    }, compLayer).textContent = '123';
  });

  // Bus 110: sources from Sys1 VDB1 (2420) & Sys2 VDB2 (3195)
  const x103Bus110 = 1805 + 615; // 2420
  const x113Bus110 = 2580 + 615; // 3195
  const xM1Feed = M1_M2_BANK.xFeed;
  const xMaFeed = MA_BANK.xFeed;
  const xT1Feed = T1_T2_BANK.xFeed;
  const iBus110Mid = () => branchI('VDB1') - branchI('QF24') - branchI('FEEDER_M1') - branchI('FEEDER_MA') - branchI('FEEDER_T1');

  const probeBus110 = { node: 'w110', label: 'Main Train Bus 110 (+110VDC)' };
  // Left dead-end stub (no load left of M1/M2 feeder)
  addWire([[xM1Feed, BUS_Y[110]], [50, BUS_Y[110]]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => false,
    colorFn: dcColor,
    probe: probeBus110
  });
  addWire([[xMaFeed, BUS_Y[110]], [xM1Feed, BUS_Y[110]]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => hasBranchFlow('FEEDER_M1'),
    colorFn: dcColor,
    probe: probeBus110
  });
  addWire([[xT1Feed, BUS_Y[110]], [xMaFeed, BUS_Y[110]]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => sumBranchFlow('FEEDER_M1', 'FEEDER_MA'),
    colorFn: dcColor,
    probe: probeBus110
  });
  addWire([[x103Bus110, BUS_Y[110]], [xT1Feed, BUS_Y[110]]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => sumBranchFlow('FEEDER_M1', 'FEEDER_MA', 'FEEDER_T1'),
    colorFn: dcColor,
    probe: probeBus110
  });
  // Middle tie between Sys1 (2420) and Sys2 (3195): carries exact KCL cross-feed current
  addWire([[x103Bus110, BUS_Y[110]], [x113Bus110, BUS_Y[110]]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => Math.abs(iBus110Mid()) > FLOW_MIN_A,
    reverseFn: () => iBus110Mid() < -FLOW_MIN_A,
    colorFn: dcColor,
    probe: probeBus110
  });
  // Right span (3195 -> Mc1/Mc2 bank): carries FBT + PVL1 + DCCP1 + Mc1/Mc2 consumer loads
  addWire([[x113Bus110, BUS_Y[110]], [xBus110End, BUS_Y[110]]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => sumBranchFlow('FBT', 'QF5', 'QF17', 'FEEDER_MC'),
    colorFn: dcColor,
    probe: probeBus110
  });
  [55, 620, 1260, 3400].forEach(lx => {
    el('text', {
      x: lx, y: BUS_Y[110] - 5, fill: '#94a3b8',
      'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700'
    }, compLayer).textContent = '110';
  });

  // Bus 121 (Standby Control): VDB9 (2325) & VDB10 (3100) feeding Sys1/Sys2 relays & SBT (3480)
  const xAuxBus121 = 1805 + 50;  // 1855 (leftmost load on Bus 121: KC1 aux PB01)
  const x105Bus121 = 1805 + 520; // 2325 (Sys1 VDB9 junction)
  const x116Bus121 = 2580 + 135; // 2715 (Sys2 KC2 latch drop)
  const x115Bus121 = 2580 + 520; // 3100 (Sys2 VDB10 junction)
  const iBus121Sys1 = () => branchI('KC1_aux_pb01') + branchI('KC1_latch') + branchI('KC3_timed');
  const iBus121MidL = () => branchI('VDB9') - iBus121Sys1();
  const iBus121MidR = () => branchI('VDB10') - branchI('SBT');

  const probeBus121 = { node: 'w121', label: 'Train Bus 121 (Standby Control)' };
  // Left dead-end stub (no grounded load left of xAuxBus121)
  addWire([[xAuxBus121, BUS_Y[121]], [50, BUS_Y[121]]], {
    evalFn: () => state.nodes.w121,
    flowFn: () => false,
    colorFn: dcColor,
    probe: probeBus121
  });
  addWire([[x105Bus121, BUS_Y[121]], [xAuxBus121, BUS_Y[121]]], {
    evalFn: () => state.nodes.w121,
    flowFn: () => Math.abs(iBus121Sys1()) > FLOW_MIN_A,
    colorFn: dcColor,
    probe: probeBus121
  });
  addWire([[x105Bus121, BUS_Y[121]], [x116Bus121, BUS_Y[121]]], {
    evalFn: () => state.nodes.w121,
    flowFn: () => Math.abs(iBus121MidL()) > FLOW_MIN_A,
    reverseFn: () => iBus121MidL() < -FLOW_MIN_A,
    colorFn: dcColor,
    probe: probeBus121
  });
  addWire([[x115Bus121, BUS_Y[121]], [x116Bus121, BUS_Y[121]]], {
    evalFn: () => state.nodes.w121,
    flowFn: () => Math.abs(iBus121MidR()) > FLOW_MIN_A,
    reverseFn: () => iBus121MidR() < -FLOW_MIN_A,
    colorFn: dcColor,
    probe: probeBus121
  });
  addWire([[x115Bus121, BUS_Y[121]], [xBus121End, BUS_Y[121]]], {
    evalFn: () => state.nodes.w121,
    flowFn: () => hasBranchFlow('SBT'),
    colorFn: dcColor,
    probe: probeBus121
  });
  [55, 620, 1260, 3400].forEach(lx => {
    el('text', {
      x: lx, y: BUS_Y[121] - 5, fill: '#94a3b8',
      'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700'
    }, compLayer).textContent = '121';
  });

  // Bus 122 (SBT Start): SBT output (3458) -> KC2 (2820) -> KC1 (2045) -> open left stub (50)
  const xKc2Bus122 = 2580 + 240; // 2820
  const xKc1Bus122 = 1805 + 240; // 2045
  const probeBus122 = { node: 'w122', label: 'Train Bus 122 (SBT Start)' };
  addWire([[sbtOutX, BUS_Y[122]], [xKc2Bus122, BUS_Y[122]]], {
    evalFn: () => state.nodes.w122,
    flowFn: () => sumBranchFlow('SBT_ISO1', 'SBT_ISO2'),
    colorFn: dcColor,
    probe: probeBus122
  });
  addWire([[xKc2Bus122, BUS_Y[122]], [xKc1Bus122, BUS_Y[122]]], {
    evalFn: () => state.nodes.w122,
    flowFn: () => hasBranchFlow('SBT_ISO1'),
    colorFn: dcColor,
    probe: probeBus122
  });
  addWire([[xKc1Bus122, BUS_Y[122]], [50, BUS_Y[122]]], {
    evalFn: () => state.nodes.w122,
    flowFn: () => false, // Open left stub (no grounded load left of KC1)
    colorFn: dcColor,
    probe: probeBus122
  });
  [55, 620, 1260, 3400].forEach(lx => {
    el('text', {
      x: lx, y: BUS_Y[122] - 5, fill: '#94a3b8',
      'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700'
    }, compLayer).textContent = '122';
  });

  // Inter-Car 108-Pin Connectors
  [592, 1232, 3372].forEach(cx => {
    el('rect', {
      x: cx - 10, y: 98, width: 20, height: 154, rx: 4,
      fill: '#0f172a', stroke: '#475569', 'stroke-width': 1.5, 'stroke-dasharray': '3 2'
    }, connLayer);
    Object.values(BUS_Y).forEach(by => {
      el('circle', { cx: cx - 5, cy: by, r: 2.5, fill: '#38bdf8' }, connLayer);
      el('circle', { cx: cx + 5, cy: by, r: 2.5, fill: '#38bdf8' }, connLayer);
    });
    el('text', {
      x: cx, y: 268, 'text-anchor': 'middle', fill: '#64748b',
      'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '600'
    }, connLayer).textContent = '108-Pin';
  });
}

function buildConsumerBank(feederId, xFeed, columns, onToggleBreaker) {
  const ySubBus = 465;
  const yTopMcb = 405; // Top MCB terminals: y = 387 (top) .. 423 (bot)
  const yBotMcb = 525; // Bot MCB terminals: y = 507 (top) .. 543 (bot)
  const xs = columns.map(c => c.x);
  const xMin = Math.min(xFeed, ...xs);
  const xMax = Math.max(xFeed, ...xs);

  // 1. Dedicated vertical feeder drop from Bus 110 to horizontal distribution bar
  const probeSub110 = { node: 'w110', label: 'Bus 110 Sub-Feeder', branch: feederId };
  addWire([[xFeed, BUS_Y[110]], [xFeed, ySubBus]], {
    junctionStart: xFeed < MC1_MC2_BANK.xFeed,
    junctionEnd: true,
    evalFn: () => state.nodes.w110,
    flowFn: () => hasBranchFlow(feederId),
    colorFn: dcColor,
    probe: probeSub110
  });
  if (xFeed <= 3480) addArcBridge(xFeed, BUS_Y[121], '#10b981');
  if (xFeed <= 3458) addArcBridge(xFeed, BUS_Y[122], '#10b981');
  if (xFeed <= 3538) addArcBridge(xFeed, BUS_Y[123], '#10b981');

  // 2. Horizontal 110V distribution bar (flows only when at least one MCB in bank is closed)
  if (xMax > xMin) {
    addWire([[xMin, ySubBus], [xMax, ySubBus]], {
      evalFn: () => state.nodes.w110,
      flowFn: () => hasBranchFlow(feederId),
      colorFn: dcColor,
      probe: probeSub110
    });
  }

  // 3. Individual upward (top) and downward (bottom) MCB branches
  columns.forEach(col => {
    const { x, top, bot } = col;
    const isBranch = (x > xMin && x < xMax) || !!(top && bot);
    if (top) {
      addWire([[x, ySubBus], [x, yTopMcb + 18]], {
        junctionStart: isBranch,
        evalFn: () => state.nodes.w110,
        flowFn: () => hasBranchFlow(top.id),
        colorFn: dcColor,
        probe: { node: 'w110', label: `Bus 110 → ${top.qf}`, branch: top.id }
      });
      addMCB(top.id, x, yTopMcb, top.qf, top.wire, top.name, '', 'vertical', 'top', onToggleBreaker);
      addWire([[x, yTopMcb - 18], [x, 342]], {
        evalFn: () => state.nodes.w110 && state.breakers[top.id],
        flowFn: () => hasBranchFlow(top.id),
        colorFn: dcBranchColor,
        probe: {
          label: `Wire ${top.wire || top.qf} (${top.qf} · ${top.name})`,
          branch: top.id,
          voltageFn: () => (state.breakers[top.id] ? (state.nodeVoltages.w110 || 0) : 0)
        }
      });
    }

    if (bot) {
      addWire([[x, ySubBus], [x, yBotMcb - 18]], {
        junctionStart: isBranch && !top,
        evalFn: () => state.nodes.w110,
        flowFn: () => hasBranchFlow(bot.id),
        colorFn: dcColor,
        probe: { node: 'w110', label: `Bus 110 → ${bot.qf}`, branch: bot.id }
      });
      const mcbOrient = bot.doublePole ? { doublePole: true, poleDx: 22, gndWire: bot.gndWire } : 'vertical';
      addMCB(bot.id, x, yBotMcb, bot.qf, bot.wire, bot.name, '', mcbOrient, 'bottom', onToggleBreaker);
      addWire([[x, yBotMcb + 18], [x, 588]], {
        evalFn: () => state.nodes.w110 && state.breakers[bot.id],
        flowFn: () => hasBranchFlow(bot.id),
        colorFn: dcBranchColor,
        probe: {
          label: `Wire ${bot.wire || bot.qf} (${bot.qf} · ${bot.name})`,
          branch: bot.id,
          voltageFn: () => (state.breakers[bot.id] ? (state.nodeVoltages.w110 || 0) : 0)
        }
      });
      if (bot.doublePole) {
        const xGndPole = x + 22;
        // Ground return from ATP (100A) up through right pole of QF31 to common ground 100
        addWire([[xGndPole, 588], [xGndPole, yBotMcb + 18]], {
          ground: true,
          evalFn: () => state.nodes.w110 && state.breakers[bot.id],
          flowFn: () => hasBranchFlow(bot.id)
        });
        addWire([[xGndPole, yBotMcb - 18], [xGndPole, 415], [xGndPole + 18, 415], [xGndPole + 18, 427]], {
          ground: true,
          evalFn: () => state.nodes.w110 && state.breakers[bot.id],
          flowFn: () => hasBranchFlow(bot.id)
        });
        addArcBridge(xGndPole, ySubBus, '#94a3b8');
        addGround100(xGndPole + 18, 427, '100');
      }
    }
  });
}

function buildCoreSystem(cfg, compLayer, onToggleBreaker, onToggleCoilFault, onToggleContactFault) {
  const {
    baseX, batLabel, acmLabel,
    qfMain, qfStandby, qfAcm,
    kmId, kc1Id, kc3Id, kc5Id,
    vdbMain, vdbStandby, vdbLatch, vdbKm, vdbKc1, vdbKc3, vdbKc5,
    w101Key, w102Key, w105Key, w103aKey, w103Key, w106Key, w106aKey, w107Key, w124Key,
    w101Num, w102Num, w105Num, w103aNum, w103Num, w106Num, w106aNum, w107Num, w124Num,
    acmRunKey, acmChargeKey, includeDX89
  } = cfg;

  const xColAux     = baseX + 40;   // KC1 Aux -> PB01 -> DX89 -> MVB -> VCU
  const xColLatch   = baseX + 135;  // KC1/2 NO -> 106/116 -> KC5/6 NC -> 106a/116a -> KC3/4 Coil
  const xColKc1     = baseX + 240;  // Bus 122 + VDB11/12 -> KC1/2 Coil
  const xColKm      = baseX + 340;  // Bus 121 -> KC3/4 Timed NO -> 107/117 -> KM1/2 Coil
  const xColKc5     = baseX + 435;  // Bus 123 -> KC5/6 Shutdown Coil
  const xColStdby   = baseX + 520;  // 102/112 -> QF3/4 -> 105/115 -> VDB9/10 -> Bus 121
  const xColPower   = baseX + 615;  // GB -> 101 -> QF -> 102 -> KM -> 103a -> ACM -> 103 -> VDB -> Bus 110
  const xColAcmCtrl = baseX + 700;  // Bus 110 -> QF24/25 -> 124/125 -> ACM

  const yCoilCenter = 865;
  const yCoilTop    = yCoilCenter - 15; // 850
  const yCoilBot    = yCoilCenter + 15; // 880
  const yGndRail    = 1040;
  const sysColor    = null; // Auto-resolved per wire from each wire's own probed node voltage

  // 1. Shared Bottom Ground Rail (100) for all 4 relay coils (gray animation toward ground)
  addWire([[xColLatch, yGndRail], [xColKc1, yGndRail]], {
    ground: true, evalFn: () => hasBranchFlow(`COIL_${kc3Id}`),
    flowFn: () => hasBranchFlow(`COIL_${kc3Id}`)
  });
  addWire([[xColKc1, yGndRail], [xColKm, yGndRail]], {
    ground: true, evalFn: () => sumBranchFlow(`COIL_${kc3Id}`, `COIL_${kc1Id}`),
    flowFn: () => sumBranchFlow(`COIL_${kc3Id}`, `COIL_${kc1Id}`)
  });
  addWire([[xColKc5, yGndRail], [xColKm, yGndRail]], {
    ground: true, evalFn: () => hasBranchFlow(`COIL_${kc5Id}`),
    flowFn: () => hasBranchFlow(`COIL_${kc5Id}`)
  });
  addWire([[xColKm, yGndRail], [xColKm, yGndRail + 18]], {
    ground: true, junctionStart: true,
    evalFn: () => sumBranchFlow(`COIL_${kc3Id}`, `COIL_${kc1Id}`, `COIL_${kmId}`, `COIL_${kc5Id}`),
    flowFn: () => sumBranchFlow(`COIL_${kc3Id}`, `COIL_${kc1Id}`, `COIL_${kmId}`, `COIL_${kc5Id}`)
  });
  addGround100(xColKm, yGndRail + 18, '100');

  // 2. Column 1 (System 1): KC1 Aux NO -> PB01 -> DX89 -> MVB -> VCU
  const kc1CoilNode = kc1Id === 'KC1' ? 'wKC1_coil' : 'wKC2_coil';
  const sbtIsoBranch = kc1Id === 'KC1' ? 'SBT_ISO1' : 'SBT_ISO2';
  if (includeDX89) {
    addWire([[xColAux, BUS_Y[121]], [xColAux, 752]], {
      junctionStart: true, evalFn: () => state.nodes.w121,
      flowFn: () => hasBranchFlow('KC1_aux_pb01'),
      colorFn: dcColor,
      probe: { node: 'w121', label: 'Bus 121 → KC1 Aux', branch: 'KC1_aux_pb01' }
    });
    addArcBridge(xColAux, BUS_Y[122], '#f59e0b');
    addArcBridge(xColAux, BUS_Y[123], '#f59e0b');

    addContact('KC1_aux_pb01', xColAux, 770, 'KC1', 'NO', 'vertical', false, onToggleContactFault);

    addWire([[xColAux, 788], [xColAux, 1152], [xColAux + 55, 1152]], {
      evalFn: () => state.nodes.wPB01,
      flowFn: () => hasBranchFlow('KC1_aux_pb01'),
      colorFn: dcColor,
      probe: { node: 'wPB01', label: 'Wire PB01 (KC1 Aux → DX89)', branch: 'KC1_aux_pb01' }
    });
    el('text', { x: xColAux + 10, y: 1145, fill: '#22d3ee', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700' }, compLayer).textContent = 'PB01';

    const dxBox = el('rect', {
      x: xColAux + 55, y: 1128, width: 112, height: 48, rx: 6,
      fill: '#0f172a', stroke: '#0284c7', 'stroke-width': 2
    }, compLayer);
    el('text', { x: xColAux + 111, y: 1149, 'text-anchor': 'middle', fill: '#38bdf8', 'font-family': 'ui-monospace, monospace', 'font-size': 12, 'font-weight': '700' }, compLayer).textContent = 'DX89 (Sh.89)';
    const dxTxt = el('text', { x: xColAux + 111, y: 1167, 'text-anchor': 'middle', fill: '#94a3b8', 'font-family': 'ui-monospace, monospace', 'font-size': 9 }, compLayer);
    dxTxt.textContent = 'PB01: OPEN';
    cfg.dxBoxEl = dxBox;
    cfg.dxStatusEl = dxTxt;

    addWire([[xColAux + 167, 1152], [xColAux + 225, 1152]], {
      evalFn: () => state.dx89ShutdownRequested, colorFn: () => '#06b6d4',
      probe: { label: 'MVB Data Bus (DX89 → VCU)', statusFn: () => (state.dx89ShutdownRequested ? 'MVB SHUTDOWN SIGNAL' : 'MVB IDLE'), voltageFn: () => (state.dx89ShutdownRequested ? 5.0 : 0.0) }
    });
    el('text', { x: xColAux + 196, y: 1145, 'text-anchor': 'middle', fill: '#22d3ee', 'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700' }, compLayer).textContent = 'MVB';

    const vcuBox = el('rect', {
      x: xColAux + 225, y: 1124, width: 195, height: 56, rx: 6,
      fill: '#0f172a', stroke: '#334155', 'stroke-width': 1.8
    }, compLayer);
    el('text', { x: xColAux + 322, y: 1145, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700' }, compLayer).textContent = 'VCU → IDU, DCU/M, DCU/A';
    const vcuTxt = el('text', { x: xColAux + 322, y: 1166, 'text-anchor': 'middle', fill: '#64748b', 'font-family': 'ui-monospace, monospace', 'font-size': 9.2 }, compLayer);
    vcuTxt.textContent = 'STANDBY / NORMAL';
    cfg.vcuBoxEl = vcuBox;
    cfg.vcuStatusEl = vcuTxt;
  }

  // 3. Column 2: Self-Latching Loop + Off-Delay Timer KC3/KC4
  addWire([[xColLatch, BUS_Y[121]], [xColLatch, 522]], {
    junctionStart: true, evalFn: () => state.nodes.w121,
    flowFn: () => hasBranchFlow(`${kc1Id}_latch`),
    colorFn: dcColor,
    probe: { node: 'w121', label: `Bus 121 → ${kc1Id} Latch`, branch: `${kc1Id}_latch` }
  });
  addArcBridge(xColLatch, BUS_Y[122], '#f59e0b');
  addArcBridge(xColLatch, BUS_Y[123], '#f59e0b');

  addContact(kc1Id + '_latch', xColLatch, 540, kc1Id, 'NO', 'vertical', false, onToggleContactFault);

  addWire([[xColLatch, 558], [xColLatch, 622]], {
    evalFn: () => state.nodes[w106Key],
    flowFn: () => hasBranchFlow(`${kc1Id}_latch`),
    colorFn: dcColor,
    probe: { node: w106Key, label: `Wire ${w106Num} (${kc1Id} NO → ${kc5Id} NC)`, branch: `${kc1Id}_latch` }
  });
  el('text', { x: xColLatch - 10, y: 595, 'text-anchor': 'end', fill: '#f59e0b', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w106Num;

  addContact(kc5Id + '_nc', xColLatch, 640, kc5Id, 'NC', 'vertical', false, onToggleContactFault);

  const yNode106a = 740;
  const probe106a = { node: w106aKey, label: `Wire ${w106aNum} (Latch & ${kc3Id} Coil)`, branch: `COIL_${kc3Id}` };
  addWire([[xColLatch, 658], [xColLatch, yNode106a]], {
    junctionEnd: true, evalFn: () => state.nodes[w106aKey],
    flowFn: () => hasBranchFlow(`${kc5Id}_nc`),
    colorFn: dcColor,
    probe: probe106a
  });
  el('text', { x: xColLatch - 10, y: 705, 'text-anchor': 'end', fill: '#f59e0b', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w106aNum;

  addWire([[xColLatch, yNode106a], [xColLatch, yCoilTop]], {
    evalFn: () => state.nodes[w106aKey],
    flowFn: () => hasBranchFlow(`COIL_${kc3Id}`),
    colorFn: dcColor,
    probe: probe106a
  });
  addCoil(kc3Id, xColLatch, yCoilCenter, kc3Id, 'OFF-DELAY', onToggleCoilFault);

  // Parallel flyback diode VDB7 / VDB8
  const xDiodeKc3 = xColLatch - 36;
  addWire([[xColLatch, yCoilTop - 16], [xDiodeKc3, yCoilTop - 16], [xDiodeKc3, yCoilCenter - 8]], {
    evalFn: () => state.flybackFlash[vdbKc3] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: w106aKey, label: `${vdbKc3} Cathode (${kc3Id} Flyback)` }
  });
  addDiode(vdbKc3, xDiodeKc3, yCoilCenter, vdbKc3, 'up', 'left');
  addWire([[xDiodeKc3, yCoilCenter + 8], [xDiodeKc3, yCoilBot + 16], [xColLatch, yCoilBot + 16]], {
    evalFn: () => state.flybackFlash[vdbKc3] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: 'GND', label: `${vdbKc3} Anode (GND 100)` }
  });
  addWire([[xColLatch, yCoilBot], [xColLatch, yGndRail]], {
    ground: true, evalFn: () => hasBranchFlow(`COIL_${kc3Id}`),
    flowFn: () => hasBranchFlow(`COIL_${kc3Id}`)
  });

  // Latch diode VDB11 / VDB12 to xColKc1
  const xVdbLatch = (xColLatch + xColKc1) / 2;
  addWire([[xColLatch, yNode106a], [xVdbLatch - 8, yNode106a]], {
    evalFn: () => state.nodes[w106aKey],
    flowFn: () => hasBranchFlow(vdbLatch),
    colorFn: dcColor,
    probe: { node: w106aKey, label: `Wire ${w106aNum} → ${vdbLatch} Anode`, branch: vdbLatch }
  });
  addDiode(vdbLatch, xVdbLatch, yNode106a, vdbLatch, 'right');
  addWire([[xVdbLatch + 8, yNode106a], [xColKc1, yNode106a]], {
    junctionEnd: true, evalFn: () => state.nodes[w106aKey],
    flowFn: () => hasBranchFlow(vdbLatch),
    colorFn: dcColor,
    probe: { node: kc1CoilNode, label: `${vdbLatch} Cathode → ${kc1Id} Coil`, branch: vdbLatch }
  });

  // 4. Column 3: Bus 122 + Latch -> KC1/KC2 Coil
  addWire([[xColKc1, BUS_Y[122]], [xColKc1, yNode106a]], {
    junctionStart: true, evalFn: () => state.nodes.w122,
    flowFn: () => hasBranchFlow(sbtIsoBranch),
    colorFn: dcColor,
    probe: { node: 'w122', label: `Bus 122 → ${kc1Id} Coil`, branch: sbtIsoBranch }
  });
  addArcBridge(xColKc1, BUS_Y[123], '#fbbf24');

  addWire([[xColKc1, yNode106a], [xColKc1, yCoilTop]], {
    evalFn: () => state.nodes.w122 || state.nodes[w106aKey],
    flowFn: () => hasBranchFlow(`COIL_${kc1Id}`),
    colorFn: dcColor,
    probe: { node: kc1CoilNode, label: `${kc1Id} Coil Feed`, branch: `COIL_${kc1Id}` }
  });
  addCoil(kc1Id, xColKc1, yCoilCenter, kc1Id, '', onToggleCoilFault);

  const xDiodeKc1 = xColKc1 + 36;
  addWire([[xColKc1, yCoilTop - 16], [xDiodeKc1, yCoilTop - 16], [xDiodeKc1, yCoilCenter - 8]], {
    evalFn: () => state.flybackFlash[vdbKc1] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: kc1CoilNode, label: `${vdbKc1} Cathode (${kc1Id} Flyback)` }
  });
  addDiode(vdbKc1, xDiodeKc1, yCoilCenter, vdbKc1, 'up');
  addWire([[xDiodeKc1, yCoilCenter + 8], [xDiodeKc1, yCoilBot + 16], [xColKc1, yCoilBot + 16]], {
    evalFn: () => state.flybackFlash[vdbKc1] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: 'GND', label: `${vdbKc1} Anode (GND 100)` }
  });
  addWire([[xColKc1, yCoilBot], [xColKc1, yGndRail]], {
    ground: true, evalFn: () => hasBranchFlow(`COIL_${kc1Id}`),
    flowFn: () => hasBranchFlow(`COIL_${kc1Id}`)
  });

  // 5. Column 4: Bus 121 -> KC3/KC4 Timed NO -> 107/117 -> KM1/KM2 Coil
  addWire([[xColKm, BUS_Y[121]], [xColKm, 622]], {
    junctionStart: true, evalFn: () => state.nodes.w121,
    flowFn: () => hasBranchFlow(`${kc3Id}_timed`),
    colorFn: dcColor,
    probe: { node: 'w121', label: `Bus 121 → ${kc3Id} Timed NO`, branch: `${kc3Id}_timed` }
  });
  addArcBridge(xColKm, BUS_Y[122], '#f59e0b');
  addArcBridge(xColKm, BUS_Y[123], '#f59e0b');

  addContact(kc3Id + '_timed', xColKm, 640, kc3Id, 'NO', 'vertical', true, onToggleContactFault);

  addWire([[xColKm, 658], [xColKm, yCoilTop]], {
    evalFn: () => state.nodes[w107Key],
    flowFn: () => hasBranchFlow(`COIL_${kmId}`),
    colorFn: dcColor,
    probe: { node: w107Key, label: `Wire ${w107Num} (${kc3Id} → ${kmId} Coil)`, branch: `COIL_${kmId}` }
  });
  el('text', { x: xColKm - 10, y: 745, 'text-anchor': 'end', fill: '#f59e0b', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w107Num;

  addCoil(kmId, xColKm, yCoilCenter, kmId, '', onToggleCoilFault);

  const xDiodeKm = xColKm + 36;
  addWire([[xColKm, yCoilTop - 16], [xDiodeKm, yCoilTop - 16], [xDiodeKm, yCoilCenter - 8]], {
    evalFn: () => state.flybackFlash[vdbKm] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: w107Key, label: `${vdbKm} Cathode (${kmId} Flyback)` }
  });
  addDiode(vdbKm, xDiodeKm, yCoilCenter, vdbKm, 'up');
  addWire([[xDiodeKm, yCoilCenter + 8], [xDiodeKm, yCoilBot + 16], [xColKm, yCoilBot + 16]], {
    evalFn: () => state.flybackFlash[vdbKm] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: 'GND', label: `${vdbKm} Anode (GND 100)` }
  });
  addWire([[xColKm, yCoilBot], [xColKm, yGndRail]], {
    ground: true, evalFn: () => hasBranchFlow(`COIL_${kmId}`),
    flowFn: () => hasBranchFlow(`COIL_${kmId}`)
  });

  // 6. Column 5: Bus 123 Shutdown -> KC5/KC6 Coil
  addWire([[xColKc5, BUS_Y[123]], [xColKc5, yCoilTop]], {
    junctionStart: true, evalFn: () => state.nodes.w123,
    flowFn: () => hasBranchFlow(`COIL_${kc5Id}`),
    colorFn: () => '#ef4444',
    probe: { node: 'w123', label: `Bus 123 → ${kc5Id} Coil`, branch: `COIL_${kc5Id}` }
  });
  addCoil(kc5Id, xColKc5, yCoilCenter, kc5Id, '', onToggleCoilFault);

  const xDiodeKc5 = xColKc5 + 36;
  addWire([[xColKc5, yCoilTop - 16], [xDiodeKc5, yCoilTop - 16], [xDiodeKc5, yCoilCenter - 8]], {
    evalFn: () => state.flybackFlash[vdbKc5] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: 'w123', label: `${vdbKc5} Cathode (${kc5Id} Flyback)` }
  });
  addDiode(vdbKc5, xDiodeKc5, yCoilCenter, vdbKc5, 'up');
  addWire([[xDiodeKc5, yCoilCenter + 8], [xDiodeKc5, yCoilBot + 16], [xColKc5, yCoilBot + 16]], {
    evalFn: () => state.flybackFlash[vdbKc5] > 0.05, colorFn: () => '#38bdf8',
    probe: { node: 'GND', label: `${vdbKc5} Anode (GND 100)` }
  });
  addWire([[xColKc5, yCoilBot], [xColKc5, yGndRail]], {
    ground: true, evalFn: () => hasBranchFlow(`COIL_${kc5Id}`),
    flowFn: () => hasBranchFlow(`COIL_${kc5Id}`)
  });

  // 7. Columns 6, 7, 8: Vertical Battery -> QF -> 102 -> KM -> 103a -> ACM -> 103 -> VDB -> Bus 110
  const yBatCenter  = 955;
  const yQfMain     = 855;
  const yNode102    = 795;
  const yKmMain     = 735;
  const yAcmBot     = 665;
  const yAcmTop     = 570;
  const yVdbMain    = 495;
  const yAcmCtrlTap = 435;

  // Battery Symbol GB1 / GB2
  el('rect', { x: xColPower - 26, y: yBatCenter - 28, width: 52, height: 56, rx: 6, fill: '#1e293b', stroke: '#f59e0b', 'stroke-width': 2 }, compLayer);
  el('line', { x1: xColPower - 10, y1: yBatCenter - 8, x2: xColPower + 10, y2: yBatCenter - 8, stroke: '#fbbf24', 'stroke-width': 3 }, compLayer);
  el('line', { x1: xColPower - 5, y1: yBatCenter - 1, x2: xColPower + 5, y2: yBatCenter - 1, stroke: '#fbbf24', 'stroke-width': 2 }, compLayer);
  el('line', { x1: xColPower - 10, y1: yBatCenter + 6, x2: xColPower + 10, y2: yBatCenter + 6, stroke: '#fbbf24', 'stroke-width': 3 }, compLayer);
  el('text', { x: xColPower - 32, y: yBatCenter - 4, 'text-anchor': 'end', fill: '#fbbf24', 'font-family': 'ui-monospace, monospace', 'font-size': 11.5, 'font-weight': '700' }, compLayer).textContent = batLabel;
  el('text', { x: xColPower - 32, y: yBatCenter + 10, 'text-anchor': 'end', fill: '#fbbf24', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700' }, compLayer).textContent = '110V';
  el('text', { x: xColPower + 16, y: yBatCenter - 14, fill: '#fbbf24', 'font-size': 11, 'font-weight': '700' }, compLayer).textContent = '+';
  el('text', { x: xColPower + 16, y: yBatCenter + 22, fill: '#94a3b8', 'font-size': 11, 'font-weight': '700' }, compLayer).textContent = '−';
  const batChargeTxt = el('text', { x: xColPower, y: yBatCenter + 21, 'text-anchor': 'middle', fill: '#34d399', 'font-family': 'ui-monospace, monospace', 'font-size': 7.8, 'font-weight': '700', visibility: 'hidden' }, compLayer);
  batChargeTxt.textContent = 'CHARGING';
  cfg.batChargeEl = batChargeTxt;

  // Battery Negative -> Ground 100 (flows only when battery delivers or absorbs current)
  addWire([[xColPower, yBatCenter + 28], [xColPower, yBatCenter + 57]], {
    ground: true,
    evalFn: () => hasBranchFlow(batLabel),
    flowFn: () => hasBranchFlow(batLabel)
  });
  addGround100(xColPower, yBatCenter + 57, '100');

  // Wire 101/111 (reverses downward when ACM charges battery; static color when no load)
  addWire([[xColPower, yBatCenter - 28], [xColPower, yQfMain + 18]], {
    evalFn: () => state.nodes[w101Key],
    flowFn: () => hasBranchFlow(batLabel),
    colorFn: sysColor,
    reverseFn: () => branchI(batLabel) < -FLOW_MIN_A,
    probe: { node: w101Key, label: `Wire ${w101Num} (${batLabel}+ → ${qfMain})`, branch: batLabel }
  });
  el('text', { x: xColPower + 10, y: 905, fill: '#f59e0b', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w101Num;

  addMCB(qfMain, xColPower, yQfMain, qfMain, '', '', '', 'vertical', 'bottom', onToggleBreaker);

  // Wire 102/112 (reverses downward when ACM charges battery; static color when no load)
  addWire([[xColPower, yQfMain - 18], [xColPower, yNode102]], {
    junctionEnd: true,
    evalFn: () => state.nodes[w102Key],
    flowFn: () => hasBranchFlow(qfMain),
    colorFn: sysColor,
    reverseFn: () => branchI(qfMain) < -FLOW_MIN_A,
    probe: { node: w102Key, label: `Wire ${w102Num} (${qfMain} → ${kmId}/${qfStandby})`, branch: qfMain }
  });
  el('text', { x: xColPower + 10, y: 822, fill: '#f59e0b', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w102Num;

  // Standby Branch (xColStdby): 102/112 -> QF3/QF4 -> 105/115 -> VDB9/VDB10 -> Bus 121
  addWire([[xColPower, yNode102], [xColStdby, yNode102], [xColStdby, 558]], {
    evalFn: () => state.nodes[w102Key],
    flowFn: () => hasBranchFlow(qfStandby),
    colorFn: sysColor,
    probe: { node: w102Key, label: `Wire ${w102Num} → ${qfStandby}`, branch: qfStandby }
  });
  addMCB(qfStandby, xColStdby, 540, qfStandby, '', 'CTRL', '', 'vertical', 'bottom', onToggleBreaker);

  addWire([[xColStdby, 522], [xColStdby, 338]], {
    evalFn: () => state.nodes[w105Key],
    flowFn: () => hasBranchFlow(vdbStandby),
    colorFn: sysColor,
    probe: { node: w105Key, label: `Wire ${w105Num} (${qfStandby} → ${vdbStandby})`, branch: vdbStandby }
  });
  el('text', { x: xColStdby - 10, y: 440, 'text-anchor': 'end', fill: '#f59e0b', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w105Num;

  addDiode(vdbStandby, xColStdby, 330, vdbStandby, 'up');

  addWire([[xColStdby, 322], [xColStdby, BUS_Y[121]]], {
    junctionEnd: true, evalFn: () => state.nodes[w105Key],
    flowFn: () => hasBranchFlow(vdbStandby),
    colorFn: sysColor,
    probe: { node: 'w121', label: `${vdbStandby} Cathode → Bus 121`, branch: vdbStandby }
  });
  addArcBridge(xColStdby, BUS_Y[122], '#f59e0b');
  addArcBridge(xColStdby, BUS_Y[123], '#f59e0b');

  // Main Power Column UPWARD: 102 -> KM -> 103a -> ACM (B+) -> 103 -> VDB -> Bus 110
  addWire([[xColPower, yNode102], [xColPower, yKmMain + 18]], {
    evalFn: () => state.nodes[w102Key],
    flowFn: () => hasBranchFlow(`${kmId}_main`),
    colorFn: sysColor,
    reverseFn: () => branchI(`${kmId}_main`) < -FLOW_MIN_A,
    probe: { node: w102Key, label: `Wire ${w102Num} → ${kmId} Main`, branch: `${kmId}_main` }
  });

  addContact(kmId + '_main', xColPower, yKmMain, kmId, 'NO', 'vertical', false, onToggleContactFault);

  // Wire 103a / 113a: KM1/KM2 -> ACM B+ (flows UP during battery start, REVERSES DOWNWARD when ACM charges battery!)
  addWire([[xColPower, yKmMain - 18], [xColPower, yAcmBot]], {
    evalFn: () => state.nodes[w103aKey],
    flowFn: () => hasBranchFlow(`${kmId}_main`),
    colorFn: sysColor,
    reverseFn: () => branchI(`${kmId}_main`) < -FLOW_MIN_A,
    probe: { node: w103aKey, label: `Wire ${w103aNum} (${kmId} ↔ ${acmLabel} B+)`, branch: `${kmId}_main` }
  });
  el('text', { x: xColPower + 10, y: 695, fill: '#34d399', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700' }, compLayer).textContent = w103aNum;

  // ACM1 / ACM2 Module Box
  const acmHalfW = 46;
  const acmBox = el('rect', {
    x: xColPower - acmHalfW, y: yAcmTop, width: acmHalfW * 2, height: yAcmBot - yAcmTop, rx: 8,
    fill: '#0f172a', stroke: '#475569', 'stroke-width': 2
  }, compLayer);
  el('circle', { cx: xColPower, cy: yAcmBot, r: 3.2, fill: '#34d399' }, compLayer);
  el('text', { x: xColPower + 7, y: yAcmBot - 5, fill: '#34d399', 'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700' }, compLayer).textContent = 'B+';
  el('circle', { cx: xColPower - acmHalfW, cy: yAcmBot - 15, r: 3.2, fill: '#94a3b8' }, compLayer);
  el('text', { x: xColPower - acmHalfW + 6, y: yAcmBot - 12, fill: '#94a3b8', 'font-family': 'ui-monospace, monospace', 'font-size': 9, 'font-weight': '700' }, compLayer).textContent = 'B−';

  // Internal Note 1 Bridge 103a <-> 103 inside ACM
  const yAcmMid = (yAcmTop + yAcmBot) / 2;
  addWire([[xColPower, yAcmBot], [xColPower, yAcmMid]], {
    evalFn: () => state.nodes[w103aKey],
    flowFn: () => hasBranchFlow(`${acmLabel}_bridge`),
    colorFn: sysColor,
    reverseFn: () => branchI(`${acmLabel}_bridge`) < -FLOW_MIN_A,
    probe: { node: w103aKey, label: `${acmLabel} Internal B+ (${w103aNum})`, branch: `${acmLabel}_bridge` }
  });
  addWire([[xColPower, yAcmMid], [xColPower, yAcmTop]], {
    evalFn: () => state.nodes[w103Key] || state[acmRunKey],
    flowFn: () => hasBranchFlow(vdbMain),
    colorFn: sysColor,
    probe: { node: w103Key, label: `${acmLabel} Output (${w103Num})`, branch: vdbMain }
  });

  el('text', { x: xColPower, y: yAcmTop + 18, 'text-anchor': 'middle', fill: '#f8fafc', 'font-family': 'ui-monospace, monospace', 'font-size': 13, 'font-weight': '700' }, compLayer).textContent = acmLabel;
  const acmStatusTxt = el('text', { x: xColPower, y: yAcmTop + 36, 'text-anchor': 'middle', fill: '#64748b', 'font-family': 'ui-monospace, monospace', 'font-size': 8.6, 'font-weight': '700' }, compLayer);
  acmStatusTxt.textContent = 'DCU/A · LVR: OFF';
  el('text', { x: xColPower, y: yAcmTop + 52, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 8.4 }, compLayer).textContent = '750VDC → 110VDC';
  el('text', { x: xColPower, y: yAcmTop + 66, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 7.8 }, compLayer).textContent = `CHARGER (${w103aNum}↔${w103Num})`;
  cfg.acmBoxEl = acmBox;
  cfg.acmStatusEl = acmStatusTxt;

  // ACM Negative (B-) flows DOWNWARD to Ground 100 while ACM is running or 124/125 draws control current
  const xAcmGnd = xColPower - 60;
  addWire([[xColPower - acmHalfW, yAcmBot - 15], [xAcmGnd, yAcmBot - 15], [xAcmGnd, yAcmBot + 25]], {
    ground: true,
    evalFn: () => hasBranchFlow(acmLabel) || hasBranchFlow(qfAcm),
    flowFn: () => hasBranchFlow(acmLabel) || hasBranchFlow(qfAcm)
  });
  addGround100(xAcmGnd, yAcmBot + 25, '100');

  // Wire 103 / 113: Top of ACM -> Diode VDB1/VDB2 -> Bus 110
  addWire([[xColPower, yAcmTop], [xColPower, yVdbMain + 8]], {
    evalFn: () => state.nodes[w103Key] || state[acmRunKey],
    flowFn: () => hasBranchFlow(vdbMain),
    colorFn: sysColor,
    probe: { node: w103Key, label: `Wire ${w103Num} (${acmLabel} → ${vdbMain})`, branch: vdbMain }
  });
  el('text', { x: xColPower - 10, y: 538, 'text-anchor': 'end', fill: '#10b981', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5, 'font-weight': '700' }, compLayer).textContent = w103Num;

  addDiode(vdbMain, xColPower, yVdbMain, vdbMain, 'up');

  addWire([[xColPower, yVdbMain - 8], [xColPower, yAcmCtrlTap]], {
    junctionEnd: true, evalFn: () => state.nodes[w103Key] || state[acmRunKey],
    flowFn: () => hasBranchFlow(vdbMain),
    colorFn: sysColor,
    probe: { node: 'w110', label: `${vdbMain} Cathode → Bus 110`, branch: vdbMain }
  });
  const iAcmTapToBus = () => branchI(vdbMain) - branchI(qfAcm);
  addWire([[xColPower, yAcmCtrlTap], [xColPower, BUS_Y[110]]], {
    junctionEnd: true,
    evalFn: () => state.nodes.w110,
    flowFn: () => Math.abs(iAcmTapToBus()) > FLOW_MIN_A,
    colorFn: dcColor,
    reverseFn: () => iAcmTapToBus() < -FLOW_MIN_A,
    probe: { node: 'w110', label: `Bus 110 Feeder (${acmLabel} Tap)` }
  });
  addArcBridge(xColPower, BUS_Y[121], '#10b981');
  addArcBridge(xColPower, BUS_Y[122], '#10b981');
  addArcBridge(xColPower, BUS_Y[123], '#10b981');

  // ACM Control Power Input: Bus 110 tap -> QF24/QF25 -> Wire 124/125 -> ACM right side
  addWire([[xColPower, yAcmCtrlTap], [xColAcmCtrl, yAcmCtrlTap], [xColAcmCtrl, 482]], {
    evalFn: () => state.nodes.w110,
    flowFn: () => hasBranchFlow(qfAcm),
    colorFn: dcColor,
    probe: { node: 'w110', label: `Bus 110 → ${qfAcm}`, branch: qfAcm }
  });
  addMCB(qfAcm, xColAcmCtrl, 500, qfAcm, '', `${acmLabel} PWR`, '', 'vertical', 'right', onToggleBreaker);

  addWire([[xColAcmCtrl, 518], [xColAcmCtrl, yAcmMid], [xColPower + acmHalfW, yAcmMid]], {
    evalFn: () => state.nodes[w124Key],
    flowFn: () => hasBranchFlow(qfAcm),
    colorFn: dcColor,
    probe: { node: w124Key, label: `Wire ${w124Num} (${qfAcm} → ${acmLabel} Ctrl)`, branch: qfAcm }
  });
  el('text', { x: xColAcmCtrl + 8, y: 585, fill: '#06b6d4', 'font-family': 'ui-monospace, monospace', 'font-size': 10.5 }, compLayer).textContent = w124Num;
}

function buildDrivingCab(compLayer, sbtOutX, callbacks) {
  const { onToggleBreaker, onPressSBT, onReleaseSBT, onPressFBT, onReleaseFBT } = callbacks;

  // 1. SBT Pushbutton (Bus 121 -> Bus 122)
  const xSbt = 3480;
  addWire([[xSbt, BUS_Y[121]], [xSbt, 287]], {
    evalFn: () => state.nodes.w121,
    flowFn: () => hasBranchFlow('SBT'),
    colorFn: dcColor,
    probe: { node: 'w121', label: 'Bus 121 → SBT Input', branch: 'SBT' }
  });
  addArcBridge(xSbt, BUS_Y[123], '#f59e0b');

  const sbtG = el('g', { class: 'interactive-btn', transform: `translate(${xSbt}, 305)` }, compLayer);
  el('rect', { x: -34, y: -28, width: 68, height: 56, rx: 8, fill: 'rgba(239, 68, 68, 0.14)', stroke: '#ef4444', 'stroke-width': 1.5, opacity: 0.7, class: 'btn-halo' }, sbtG);
  el('circle', { cx: 0, cy: -18, r: 3, fill: '#f59e0b' }, sbtG);
  el('circle', { cx: 0, cy: 18, r: 3, fill: '#fbbf24' }, sbtG);
  const sbtBar = el('line', { x1: 11, y1: -18, x2: 11, y2: 18, stroke: '#ef4444', 'stroke-width': 3 }, sbtG);
  const sbtCap = el('rect', { x: 11, y: -8, width: 10, height: 16, rx: 2, fill: '#ef4444' }, sbtG);
  el('text', { x: -8, y: 4, 'text-anchor': 'end', fill: '#f87171', 'font-family': 'ui-monospace, monospace', 'font-size': 12, 'font-weight': '700' }, sbtG).textContent = 'SBT';
  el('text', { x: 0, y: 38, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 9, 'font-weight': '600' }, sbtG).textContent = 'START (TAP)';
  sbtG.addEventListener('mousedown', (e) => { e.stopPropagation(); onPressSBT(); });
  sbtG.addEventListener('mouseup', () => onReleaseSBT());
  sbtG.addEventListener('mouseleave', () => onReleaseSBT());
  sbtG.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); onPressSBT(); }, { passive: false });
  sbtG.addEventListener('touchend', () => onReleaseSBT());
  schematicVisuals.sbtVisual = { bar: sbtBar, cap: sbtCap };

  addWire([[xSbt, 323], [xSbt, 355], [sbtOutX, 355], [sbtOutX, BUS_Y[122]]], {
    evalFn: () => state.nodes.w122,
    flowFn: () => hasBranchFlow('SBT'),
    colorFn: dcColor,
    probe: { node: 'w122', label: 'SBT Output → Bus 122', branch: 'SBT' }
  });

  // 2. FBT Pushbutton (Bus 110 -> Bus 123)
  const xFbt = 3560;
  addWire([[xFbt, BUS_Y[110]], [xFbt, 287]], {
    junctionStart: true, evalFn: () => state.nodes.w110,
    flowFn: () => hasBranchFlow('FBT'),
    colorFn: dcColor,
    probe: { node: 'w110', label: 'Bus 110 → FBT Input', branch: 'FBT' }
  });

  const fbtG = el('g', { class: 'interactive-btn', transform: `translate(${xFbt}, 305)` }, compLayer);
  el('rect', { x: -34, y: -28, width: 68, height: 56, rx: 8, fill: 'rgba(16, 185, 129, 0.14)', stroke: '#10b981', 'stroke-width': 1.5, opacity: 0.7, class: 'btn-halo' }, fbtG);
  el('circle', { cx: 0, cy: -18, r: 3, fill: '#10b981' }, fbtG);
  el('circle', { cx: 0, cy: 18, r: 3, fill: '#ef4444' }, fbtG);
  const fbtBar = el('line', { x1: 11, y1: -18, x2: 11, y2: 18, stroke: '#10b981', 'stroke-width': 3 }, fbtG);
  const fbtCap = el('rect', { x: 11, y: -8, width: 10, height: 16, rx: 2, fill: '#10b981' }, fbtG);
  el('text', { x: -8, y: 4, 'text-anchor': 'end', fill: '#34d399', 'font-family': 'ui-monospace, monospace', 'font-size': 12, 'font-weight': '700' }, fbtG).textContent = 'FBT';
  el('text', { x: 0, y: 38, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 9, 'font-weight': '600' }, fbtG).textContent = 'STOP (TAP)';
  fbtG.addEventListener('mousedown', (e) => { e.stopPropagation(); onPressFBT(); });
  fbtG.addEventListener('mouseup', () => onReleaseFBT());
  fbtG.addEventListener('mouseleave', () => onReleaseFBT());
  fbtG.addEventListener('touchstart', (e) => { e.stopPropagation(); e.preventDefault(); onPressFBT(); }, { passive: false });
  fbtG.addEventListener('touchend', () => onReleaseFBT());
  schematicVisuals.fbtVisual = { bar: fbtBar, cap: fbtCap };

  addWire([[xFbt, 323], [xFbt, 355], [xFbt - 22, 355], [xFbt - 22, BUS_Y[123]]], {
    evalFn: () => state.nodes.w123,
    flowFn: () => hasBranchFlow('FBT'),
    colorFn: () => '#ef4444',
    probe: { node: 'w123', label: 'FBT Output → Bus 123', branch: 'FBT' }
  });

  // 3. PVL1 Cab Voltmeter (Bus 110 -> QF5 -> 110b -> PVL1 -> Ground 100)
  const xPvl = 3645;
  addWire([[xPvl, BUS_Y[110]], [xPvl, 290]], {
    junctionStart: true, evalFn: () => state.nodes.w110,
    flowFn: () => hasBranchFlow('QF5'),
    colorFn: dcColor,
    probe: { node: 'w110', label: 'Bus 110 → QF5', branch: 'QF5' }
  });

  addMCB('QF5', xPvl, 308, 'QF5', '110b', '', '', 'vertical', 'bottom', onToggleBreaker);
  el('text', { x: xPvl, y: 376, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-family': '-apple-system, sans-serif', 'font-size': 8.8, 'font-weight': '600' }, compLayer).textContent = 'VOLTMETER';

  addWire([[xPvl, 326], [xPvl, 388]], {
    evalFn: () => state.nodes.w110b,
    flowFn: () => hasBranchFlow('QF5'),
    colorFn: dcColor,
    probe: { node: 'w110b', label: 'Wire 110b (QF5 → PVL1)', branch: 'QF5' }
  });

  const pvlG = el('g', { transform: `translate(${xPvl}, 412)` }, compLayer);
  const pvlCircle = el('circle', { cx: 0, cy: 0, r: 24, fill: '#0f172a', stroke: '#475569', 'stroke-width': 2.2 }, pvlG);
  el('text', { x: 0, y: -5, 'text-anchor': 'middle', fill: '#38bdf8', 'font-family': 'ui-monospace, monospace', 'font-size': 11, 'font-weight': '700' }, pvlG).textContent = 'PVL1';
  const pvlReadout = el('text', { x: 0, y: 11, 'text-anchor': 'middle', fill: '#94a3b8', 'font-family': 'ui-monospace, monospace', 'font-size': 10, 'font-weight': '700' }, pvlG);
  pvlReadout.textContent = '0.0V';
  schematicVisuals.pvlSvgVisual = { circle: pvlCircle, readout: pvlReadout };

  addWire([[xPvl, 436], [xPvl, 470]], {
    ground: true, evalFn: () => hasBranchFlow('QF5'),
    flowFn: () => hasBranchFlow('QF5')
  });
  addGround100(xPvl, 470, '100');

  // 4. DCCP1 (110VDC -> 24VDC Cab Power Supply) via QF17 (Wire 209)
  const xDccp = 3745;
  addWire([[xDccp, BUS_Y[110]], [xDccp, 290]], {
    junctionStart: true, evalFn: () => state.nodes.w110,
    flowFn: () => hasBranchFlow('QF17'),
    colorFn: dcColor,
    probe: { node: 'w110', label: 'Bus 110 → QF17', branch: 'QF17' }
  });

  addMCB('QF17', xDccp, 308, 'QF17', '209', '', '', 'vertical', 'bottom', onToggleBreaker);
  el('text', { x: xDccp, y: 376, 'text-anchor': 'middle', fill: '#cbd5e1', 'font-family': '-apple-system, sans-serif', 'font-size': 8.8, 'font-weight': '600' }, compLayer).textContent = 'DCCP1 IN';
  addWire([[xDccp, 326], [xDccp, 385]], {
    evalFn: () => state.nodes.w209,
    flowFn: () => hasBranchFlow('QF17'),
    colorFn: dcColor,
    probe: { node: 'w209', label: 'Wire 209 (QF17 → DCCP1 IN)', branch: 'QF17' }
  });

  const dccpBox = el('rect', {
    x: xDccp - 42, y: 385, width: 84, height: 64, rx: 7,
    fill: '#0f172a', stroke: '#475569', 'stroke-width': 2
  }, compLayer);
  el('text', { x: xDccp, y: 407, 'text-anchor': 'middle', fill: '#f8fafc', 'font-family': 'ui-monospace, monospace', 'font-size': 12, 'font-weight': '700' }, compLayer).textContent = 'DCCP1';
  el('text', { x: xDccp, y: 423, 'text-anchor': 'middle', fill: '#c084fc', 'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '600' }, compLayer).textContent = 'DC110V→24V';
  const dccpStatus = el('text', { x: xDccp, y: 439, 'text-anchor': 'middle', fill: '#64748b', 'font-family': 'ui-monospace, monospace', 'font-size': 9 }, compLayer);
  dccpStatus.textContent = '24VDC: OFF';
  schematicVisuals.dccpSvgVisual = { box: dccpBox, status: dccpStatus };

  // 110V Side Common Ground (100) coming out of DCCP1 bottom
  addWire([[xDccp, 449], [xDccp, 512]], {
    ground: true, evalFn: () => hasBranchFlow('QF17'),
    flowFn: () => hasBranchFlow('QF17')
  });
  el('text', { x: xDccp + 8, y: 484, fill: '#94a3b8', 'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700' }, compLayer).textContent = '100';
  addGround100(xDccp, 512, '100');

  // 24A (+24V) Output Bus & 24B (GND) Incoming Load Return on Right (24V) Side of DCCP1
  const x24RetCol = 3806;
  const x24Drop   = 3850;
  const y24Bus    = 700;
  const y24Mcb    = 760;
  const y24Box    = 835;
  const y24Ret    = 955;

  addWire([[xDccp + 42, 406], [x24Drop, 406], [x24Drop, y24Bus], [4325, y24Bus]], {
    evalFn: () => state.nodes.w24v,
    flowFn: () => hasBranchFlow('DCCP1'),
    colorFn: () => '#a855f7',
    probe: { node: 'w24v', label: 'Wire 24A (+24VDC Bus)', branch: 'DCCP1' }
  });
  el('text', { x: xDccp + 46, y: 398, fill: '#c084fc', 'font-family': 'ui-monospace, monospace', 'font-size': 9.5, 'font-weight': '700' }, compLayer).textContent = '24A (+24V)';

  schematicVisuals.cab24LoadBoxes = [];

  // Shared 24B (GND) return rail from 24V loads returning directly into DCCP1 right side
  addWire([[4325, y24Ret], [x24RetCol, y24Ret], [x24RetCol, 434], [xDccp + 42, 434]], {
    ground: true,
    evalFn: () => hasBranchFlow('DCCP1'),
    flowFn: () => hasBranchFlow('DCCP1'),
    probe: { node: 'GND', label: 'Wire 24B (24V Return GND)' }
  });
  el('text', { x: xDccp + 46, y: 446, fill: '#94a3b8', 'font-family': 'ui-monospace, monospace', 'font-size': 8.5, 'font-weight': '700' }, compLayer).textContent = '24B (GND)';

  CAB_24V_BRANCHES.forEach(item => {
    // Tap down from 24A (+24V) bus to MCB (flows only if this branch has a real grounded load)
    addWire([[item.x, y24Bus], [item.x, y24Mcb - 18]], {
      junctionStart: item.x < 4325, evalFn: () => state.nodes.w24v,
      flowFn: () => hasBranchFlow(item.id),
      colorFn: () => '#a855f7',
      probe: { node: 'w24v', label: `Wire 24A → ${item.id}`, branch: item.id }
    });
    addMCB(item.id, item.x, y24Mcb, item.id, item.wire, '', '', 'vertical', 'bottom', onToggleBreaker);

    if (item.spare) {
      // QF243 SPARE: Open spare wire (NO load connected to GND -> static 24V potential only, NEVER animates flow!)
      addWire([[item.x, y24Mcb + 18], [item.x, y24Box + 30]], {
        evalFn: () => state.nodes.w24v && state.breakers[item.id],
        flowFn: () => false,
        colorFn: () => '#c084fc',
        probe: { node: `w24_${item.id}`, label: `Wire ${item.wire} (${item.id} SPARE · Open)`, branch: item.id }
      });
      el('circle', { cx: item.x, cy: y24Box + 34, r: 3.5, fill: '#0f172a', stroke: '#94a3b8', 'stroke-width': 1.8 }, compLayer);
      el('text', {
        x: item.x, y: y24Box + 52, 'text-anchor': 'middle', fill: '#94a3b8',
        'font-family': 'ui-monospace, monospace', 'font-size': 10, 'font-weight': '700'
      }, compLayer).textContent = 'SPARE';
    } else {
      // Active 24V Cab Load Box + Gray Return Wire to 24B GND
      addWire([[item.x, y24Mcb + 18], [item.x, y24Box]], {
        evalFn: () => state.nodes.w24v && state.breakers[item.id],
        flowFn: () => hasBranchFlow(item.id),
        colorFn: () => '#c084fc',
        probe: { node: `w24_${item.id}`, label: `Wire ${item.wire} (${item.id} · ${item.lines.join(' ')})`, branch: item.id }
      });

      const box = el('rect', {
        x: item.x - 46, y: y24Box, width: 92, height: 54, rx: 6,
        fill: '#0f172a', stroke: '#475569', 'stroke-width': 1.8
      }, compLayer);
      item.lines.forEach((ln, idx) => {
        el('text', {
          x: item.x, y: y24Box + (item.lines.length === 1 ? 31 : (23 + idx * 15)),
          'text-anchor': 'middle', fill: '#e9d5ff',
          'font-family': '-apple-system, sans-serif', 'font-size': 9.2, 'font-weight': '700'
        }, compLayer).textContent = ln;
      });
      schematicVisuals.cab24LoadBoxes.push({ id: item.id, box });

      addWire([[item.x, y24Box + 54], [item.x, y24Ret]], {
        ground: true, junctionEnd: item.x < 4325,
        evalFn: () => hasBranchFlow(item.id),
        flowFn: () => hasBranchFlow(item.id),
        probe: { node: 'GND', label: 'Wire 24B (24V Return GND)' }
      });
    }
  });
}

export function buildSchematic(callbacks) {
  const baseLayer = document.getElementById('layer-wires-base');
  const flowLayer = document.getElementById('layer-wires-flow');
  const compLayer = document.getElementById('layer-components');
  const connLayer = document.getElementById('layer-connectors');
  const probeLayer = document.getElementById('layer-probe');

  baseLayer.innerHTML = '';
  flowLayer.innerHTML = '';
  compLayer.innerHTML = '';
  connLayer.innerHTML = '';
  if (probeLayer) probeLayer.innerHTML = '';
  resetSchematicVisuals();

  const sbtOutX = 3458;
  const fbtOutX = 3538;

  // A. 4 Main Horizontal Train Bus Wires + 108-Pin Connectors
  buildTrainBuses(compLayer, connLayer, sbtOutX, fbtOutX);

  // B. Consumer Banks for M1/M2, Ma, and T1/T2
  buildConsumerBank('FEEDER_M1', M1_M2_BANK.xFeed, M1_M2_BANK.columns, callbacks.onToggleBreaker);
  buildConsumerBank('FEEDER_MA', MA_BANK.xFeed, MA_BANK.columns, callbacks.onToggleBreaker);
  buildConsumerBank('FEEDER_T1', T1_T2_BANK.xFeed, T1_T2_BANK.columns, callbacks.onToggleBreaker);

  // C. T1/T2 Core Systems: System 1 (GB1/ACM1) & System 2 (GB2/ACM2)
  schematicVisuals.sys1Cfg = createSys1Config();
  buildCoreSystem(schematicVisuals.sys1Cfg, compLayer, callbacks.onToggleBreaker, callbacks.onToggleCoilFault, callbacks.onToggleContactFault);

  schematicVisuals.sys2Cfg = createSys2Config();
  buildCoreSystem(schematicVisuals.sys2Cfg, compLayer, callbacks.onToggleBreaker, callbacks.onToggleCoilFault, callbacks.onToggleContactFault);

  // D. Mc1/Mc2 Driving Cab (SBT, FBT, PVL1, DCCP1 + 24VDC Loads) & 110VDC Bank
  buildDrivingCab(compLayer, sbtOutX, callbacks);
  buildConsumerBank('FEEDER_MC', MC1_MC2_BANK.xFeed, MC1_MC2_BANK.columns, callbacks.onToggleBreaker);
}
