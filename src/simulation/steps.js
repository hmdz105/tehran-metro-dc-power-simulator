// =========================================================================
// SECTION 2: 9-STAGE SEQUENTIAL ELECTRICITY FLOW DEFINITIONS
//   Coils actuate at t = 0s (Red/Blue glow), and ~1.0s later IN THE SAME STEP
//   their associated contactors move & glow Red/Blue sequentially!
// =========================================================================
import { STEP_RELAY_DELAY } from '../state/constants.js';
import { state } from '../state/store.js';

export const steps = [
  {
    shortLabel: "01 · Batteries GB1/GB2 → QF1/QF2 → QF3/QF4 → VDB9/10 → Bus 121",
    pathLabel: "GB1/GB2 (110V) → 101/111 → QF1/QF2 → 102/112 → QF3/QF4 → 105/115 → VDB9/VDB10 → Train Bus 121 (SBT)",
    titleEn: "Step 1: Battery Standby Path Energizes Train Bus 121 up to SBT",
    descEn: "110VDC batteries GB1 and GB2 supply voltage through Wires 101/111, main breakers QF1/QF2 (Wires 102/112), standby breakers QF3/QF4 (Wires 105/115), and blocking diodes VDB9/VDB10 to energize Train Bus 121 across all cars up to the SBT start pushbutton.",
    titleFa: "گام ۱: رسیدن ولتاژ باتری‌های GB1 و GB2 تا خط 121 و کلید فشاری SBT",
    descFa: "ولتاژ 110VDC باتری‌های GB1 و GB2 از طریق خطوط 101/111، کلیدهای مینیاتوری QF1/QF2 (خطوط 102/112)، کلیدهای QF3/QF4 (خطوط 105/115) و دیودهای VDB9 و VDB10 به خط 121 و پوش‌باتن روشن کردن قطار (SBT) در کابین می‌رسد.",
    camera: "startup",
    apply: () => {
      const b = state.breakers;
      state.nodes.w101 = true;
      state.nodes.w111 = true;
      state.nodes.w102 = b.QF1;
      state.nodes.w112 = b.QF2;
      state.nodes.w105 = state.nodes.w102 && b.QF3;
      state.nodes.w115 = state.nodes.w112 && b.QF4;
      state.nodes.w121 = state.nodes.w105 || state.nodes.w115;
    }
  },
  {
    shortLabel: "02 · Press SBT → Coils KC1/KC2 Energize → (~1s) KC1/KC2 Close (Latch & PB01)",
    pathLabel: "Bus 121 → SBT → Bus 122 (Left & Right) → Coils KC1/KC2 (Red) → [1.0s] KC1/2 NO Close → 106/116 → 106a/116a + PB01",
    titleEn: "Step 2: SBT Energizes KC1 & KC2 Coils → (~1s) KC1 & KC2 Contactors Close",
    descEn: "Pressing SBT sends Bus 121 power into Train Bus 122 (flowing left and right from SBT), energizing relay coils KC1 & KC2 (glowing red). About 1 second later in this same step, KC1 & KC2 contactors close (glowing red), latching KC1/KC2 via 121 → 106/116 → KC5/6 NC → 106a/116a → VDB11/12 and closing PB01 to DX89!",
    titleFa: "گام ۲: فشردن SBT، برقدار شدن بوبین KC1/KC2 و (~۱ ثانیه بعد) بسته شدن تیغه‌های KC1/KC2",
    descFa: "با فشردن SBT، جریان در خط 122 به سمت چپ و راست جاری شده و بوبین رله‌های KC1 و KC2 عمل می‌کنند (درخشش قرمز). حدود ۱ ثانیه بعد در همین مرحله، تیغه‌های KC1 و KC2 بسته شده (درخشش قرمز) و مدار خودنگهدار (106/116 ← KC5/6 NC ← 106a/116a ← VDB11/12) و خط PB01 به DX89 برقرار می‌شود.",
    camera: "core",
    apply: (t = STEP_RELAY_DELAY) => {
      steps[0].apply(STEP_RELAY_DELAY);
      const contactsClosed = t >= STEP_RELAY_DELAY;
      state.sbtPressed = state.nodes.w121 && !contactsClosed;
      state.nodes.w122 = state.sbtPressed;
      state.coils.KC1 = state.nodes.w121;
      state.coils.KC2 = state.nodes.w121;
      state.contactStates.KC1 = state.coils.KC1 && contactsClosed;
      state.contactStates.KC2 = state.coils.KC2 && contactsClosed;
      state.nodes.w106 = state.nodes.w121 && state.contactStates.KC1;
      state.nodes.w116 = state.nodes.w121 && state.contactStates.KC2;
      state.nodes.w106a = state.nodes.w106;
      state.nodes.w116a = state.nodes.w116;
      state.nodes.wPB01 = state.nodes.w121 && state.contactStates.KC1;
    }
  },
  {
    shortLabel: "03 · Coils KC3/KC4 Energize → (~1s) KC3/KC4 Contactors Close (107/117)",
    pathLabel: "Wires 106a & 116a → Timer Coils KC3 & KC4 (Red) → [1.0s] KC3 & KC4 NO Close → Wires 107 & 117",
    titleEn: "Step 3: Off-Delay Timer Coils KC3 & KC4 Energize → (~1s) Contactors Close",
    descEn: "Wires 106a & 116a energize the 30-second off-delay timer coils KC3 & KC4 (glowing red). About 1 second later in this same step, KC3 & KC4 NO contacts close (glowing red), routing Bus 121 voltage into Wires 107 & 117.",
    titleFa: "گام ۳: برقدار شدن بوبین تایمرهای KC3/KC4 و (~۱ ثانیه بعد) بسته شدن تیغه‌های KC3/KC4",
    descFa: "خطوط 106a و 116a بوبین تایمرهای تأخیر در قطع ۳۰ ثانیه‌ای KC3 و KC4 را برقدار می‌کنند (درخشش قرمز). حدود ۱ ثانیه بعد در همین مرحله، تیغه‌های KC3 و KC4 بسته شده (درخشش قرمز) و خطوط 107 و 117 را برقدار می‌کنند.",
    camera: "startup",
    apply: (t = STEP_RELAY_DELAY) => {
      steps[1].apply(STEP_RELAY_DELAY);
      const contactsClosed = t >= STEP_RELAY_DELAY;
      state.coils.KC3 = state.nodes.w106a;
      state.coils.KC4 = state.nodes.w116a;
      state.kc3Timer = state.coils.KC3 ? 30.0 : 0;
      state.kc4Timer = state.coils.KC4 ? 30.0 : 0;
      state.contactStates.KC3 = state.coils.KC3 && contactsClosed;
      state.contactStates.KC4 = state.coils.KC4 && contactsClosed;
      state.nodes.w107 = state.nodes.w121 && state.contactStates.KC3;
      state.nodes.w117 = state.nodes.w121 && state.contactStates.KC4;
    }
  },
  {
    shortLabel: "04 · Coils KM1/KM2 Energize → (~1s) KM1/KM2 Close → Bus 110 (110V)",
    pathLabel: "107/117 → Coils KM1 & KM2 (Red) → [1.0s] KM1/2 Close → 103a/113a → ACM → 103/113 → Bus 110 (110V) → QF24/25 → 124/125",
    titleEn: "Step 4: Main Contactor Coils KM1 & KM2 Energize → (~1s) Contactors Close & Power Bus 110",
    descEn: "Wires 107 & 117 energize main contactor coils KM1 & KM2 (glowing red). About 1 second later in this same step, KM1 & KM2 main contacts close (glowing red), sending battery voltage via 103a/113a → ACM1/2 (B+ internal link) → 103/113 → VDB1/2 to energize Main Bus 110 (PVL1 = 110.0V, DCCP1 = 24VDC) as well as control lines 124 & 125 through QF24 & QF25 while ACM1 and ACM2 are still off.",
    titleFa: "گام ۴: برقدار شدن بوبین KM1/KM2 و (~۱ ثانیه بعد) بسته شدن کنتاکتورها و برقدار شدن خط 110",
    descFa: "خطوط 107 و 117 بوبین کنتاکتورهای اصلی KM1 و KM2 را برقدار می‌کنند (درخشش قرمز). حدود ۱ ثانیه بعد در همین مرحله، تیغه‌های KM1 و KM2 بسته شده (درخشش قرمز) و ولتاژ باتری از مسیر 103a/113a ← لینک داخلی ACM ← 103/113 ← VDB1/2 به خط اصلی 110 (110V روی PVL1 و 24VDC در DCCP1) و همچنین خطوط کنترل 124 و 125 از طریق QF24 و QF25 می‌رسد در حالی که ACM1 و ACM2 هنوز خاموش هستند.",
    camera: "core",
    apply: (t = STEP_RELAY_DELAY) => {
      const b = state.breakers;
      steps[2].apply(STEP_RELAY_DELAY);
      const contactsClosed = t >= STEP_RELAY_DELAY;
      state.coils.KM1 = state.nodes.w107;
      state.coils.KM2 = state.nodes.w117;
      state.contactStates.KM1 = state.coils.KM1 && contactsClosed;
      state.contactStates.KM2 = state.coils.KM2 && contactsClosed;
      state.nodes.w103a = state.nodes.w102 && state.contactStates.KM1;
      state.nodes.w113a = state.nodes.w112 && state.contactStates.KM2;
      state.nodes.w103 = state.acm1Fault ? false : state.nodes.w103a;
      state.nodes.w113 = state.nodes.w113a;
      state.nodes.w110 = state.nodes.w103 || state.nodes.w113;
      state.nodes.w124 = state.nodes.w110 && b.QF24;
      state.nodes.w125 = state.nodes.w110 && b.QF25;
      state.nodes.w110b = state.nodes.w110 && b.QF5;
      state.nodes.w209 = state.nodes.w110 && b.QF17;
      state.nodes.w24v = state.nodes.w209;
      state.pvl1Voltage = state.nodes.w110b ? 110.0 : 0;
    }
  },
  {
    shortLabel: "05 · Bus 110 Powers QF24/QF25 (124/125) → ACM1/ACM2 Boot Up",
    pathLabel: "Main Bus 110 → Breakers QF24 & QF25 → Wires 124 & 125 → ACM1/ACM2 (DCU/A + 750V → LVR)",
    titleEn: "Step 5: ACM1 & ACM2 Receive Control Power (124/125) & Start LVR",
    descEn: "Main Bus 110 feeds control power through breakers QF24 (Wire 124) and QF25 (Wire 125) to ACM1 and ACM2. Once DCU/A boots up and verifies 750VDC third-rail power, LVR closes inside ACM1 and ACM2!",
    titleFa: "گام ۵: تغذیه کنترل ACM1 و ACM2 از طریق QF24/QF25 (خطوط 124/125) و روشن شدن LVR",
    descFa: "خط 110 از طریق کلیدهای QF24 (خط 124) و QF25 (خط 125) به منبع تغذیه ACM1 و ACM2 می‌رسد. با روشن شدن DCU/A و تأیید وجود ولتاژ 750VDC، کنتاکتور LVR در ACM1 و ACM2 وصل می‌شود.",
    camera: "startup",
    apply: () => {
      const b = state.breakers;
      steps[3].apply(STEP_RELAY_DELAY);
      state.nodes.w124 = state.nodes.w110 && b.QF24;
      state.nodes.w125 = state.nodes.w110 && b.QF25;
      state.acm1Running = state.nodes.w124 && state.has750V && !state.acm1Fault;
      state.acm2Running = state.nodes.w125 && state.has750V;
    }
  },
  {
    shortLabel: "06 · ACM1/ACM2 Supply Bus 110 (114.5V) & Charge Batteries via 103a/113a",
    pathLabel: "ACM1/2 → 103/113 → Bus 110 (114.5V)  +  Reversed Charge: ACM1/2 (B+) → 103a/113a → KM1/2 → 102/112 → GB1/2",
    titleEn: "Step 6: ACM1 & ACM2 Supply Bus 110 & Reverse-Charge Batteries via 103a/113a",
    descEn: "Once LVR closes, ACM1 & ACM2 supply Main Bus 110 via Wires 103/113 at 114.5V (PVL1) AND reverse the current direction from ACM1/ACM2 (B+) back through Wires 103a/113a → closed KM1/KM2 → 102/112 → QF1/QF2 → 101/111 to charge batteries GB1 & GB2! (Note 5: VDB1 & VDB9 block cross-charging if ACM1 faults).",
    titleFa: "گام ۶: تغذیه خط 110 (114.5V) و شارژ معکوس باتری‌های GB1 و GB2 از طریق خطوط 103a و 113a",
    descFa: "پس از وصل LVR، مبدل‌های ACM1 و ACM2 علاوه بر تغذیه خط 110 از طریق خطوط 103/113 (114.5V روی PVL1)، جریان را به صورت معکوس از ترمینال B+ در ACM1/ACM2 ← خطوط 103a/113a ← تیغه بسته KM1/KM2 ← خطوط 102/112 ← کلیدهای QF1/QF2 ← خطوط 101/111 به باتری‌های GB1 و GB2 می‌فرستند تا باتری‌ها شارژ شوند.",
    camera: "core",
    apply: () => {
      const b = state.breakers;
      steps[4].apply(STEP_RELAY_DELAY);
      state.acm1ChargingGB1 = state.acm1Running && state.contactStates.KM1 && b.QF1;
      state.acm2ChargingGB2 = state.acm2Running && state.contactStates.KM2 && b.QF2;
      if (state.acm1Fault && !state.acm1Running) {
        state.nodes.w103 = false;
      }
      if (state.nodes.w110b) {
        state.pvl1Voltage = (state.acm1Running || state.acm2Running) ? 114.5 : 110.0;
      }
    }
  },
  {
    shortLabel: "07 · Press FBT → Coils KC5/KC6 Energize → (~1s) KC5/KC6 NC Contacts Open",
    pathLabel: "Bus 110 → FBT → Bus 123 → Coils KC5 & KC6 (Red) → [1.0s] KC5 & KC6 NC Open → 106a & 116a Cut",
    titleEn: "Step 7: Pressing FBT Energizes KC5 & KC6 Coils → (~1s) NC Contacts Open",
    descEn: "To shut down the train, pressing FBT connects Bus 110 to Train Bus 123, energizing shutdown coils KC5 & KC6 (glowing red). About 1 second later in this same step, KC5 & KC6 NC contacts swing wide open (glowing red), cutting Wires 106a & 116a!",
    titleFa: "گام ۷: فشردن FBT، برقدار شدن بوبین KC5/KC6 و (~۱ ثانیه بعد) باز شدن تیغه NC آنها",
    descFa: "برای خاموش کردن قطار، با فشردن FBT خط 123 برقدار شده و بوبین رله‌های KC5 و KC6 عمل می‌کنند (درخشش قرمز). حدود ۱ ثانیه بعد در همین مرحله، تیغه‌های NC رله‌های KC5 و KC6 باز شده (درخشش قرمز) و خطوط 106a و 116a را قطع می‌کنند.",
    camera: "core",
    apply: (t = STEP_RELAY_DELAY) => {
      steps[5].apply(STEP_RELAY_DELAY);
      const contactsOpened = t >= STEP_RELAY_DELAY;
      state.fbtPressed = state.nodes.w110;
      state.nodes.w123 = state.fbtPressed;
      state.coils.KC5 = state.nodes.w123;
      state.coils.KC6 = state.nodes.w123;
      state.contactStates.KC5 = state.coils.KC5 && contactsOpened;
      state.contactStates.KC6 = state.coils.KC6 && contactsOpened;
      state.nodes.w106a = state.nodes.w106 && !state.contactStates.KC5;
      state.nodes.w116a = state.nodes.w116 && !state.contactStates.KC6;
    }
  },
  {
    shortLabel: "08 · Coils KC1/KC2 Drop Out → (~1s) KC1/KC2 Open → DX89 → MVB → VCU",
    pathLabel: "106a/116a Cut → Coils KC1 & KC2 Off (Blue) → [1.0s] KC1/2 Open → PB01 Off → DX89 → MVB → VCU",
    titleEn: "Step 8: Coils KC1 & KC2 De-energize → (~1s) KC1/KC2 Open & DX89 Signals VCU via MVB",
    descEn: "With self-latch lines 106a & 116a broken, coils KC1 & KC2 de-energize (glowing blue; VDB5/6 absorb back-EMF). About 1 second later in this same step, KC1 & KC2 contacts open (glowing blue), cutting PB01 so DX89 transmits the shutdown code over MVB to VCU → IDU, DCU/M, DCU/A!",
    titleFa: "گام ۸: بی‌برق شدن بوبین KC1/KC2 و (~۱ ثانیه بعد) باز شدن تیغه‌های KC1/KC2 و ارسال فرمان به VCU",
    descFa: "با قطع مدار خودنگهدار (106a/116a)، بوبین‌های KC1 و KC2 بی‌برق می‌شوند (درخشش آبی). حدود ۱ ثانیه بعد در همین مرحله، تیغه‌های KC1 و KC2 باز شده (درخشش آبی)، خط PB01 قطع می‌شود و DX89 کد خاموشی را روی کابل MVB برای VCU (جهت خاموشی نرم‌افزاری IDU، DCU/M و DCU/A) ارسال می‌کند.",
    camera: "shutdown",
    apply: (t = STEP_RELAY_DELAY) => {
      const b = state.breakers;
      steps[0].apply(STEP_RELAY_DELAY);
      const contactsOpened = t >= STEP_RELAY_DELAY;

      state.fbtPressed = false;
      state.nodes.w123 = false;
      state.coils.KC5 = false;
      state.coils.KC6 = false;
      state.contactStates.KC5 = false;
      state.contactStates.KC6 = false;

      state.coils.KC1 = false;
      state.coils.KC2 = false;
      state.contactStates.KC1 = !contactsOpened;
      state.contactStates.KC2 = !contactsOpened;

      state.nodes.w106 = state.nodes.w121 && state.contactStates.KC1;
      state.nodes.w116 = state.nodes.w121 && state.contactStates.KC2;
      state.nodes.w106a = false;
      state.nodes.w116a = false;
      state.nodes.wPB01 = state.nodes.w121 && state.contactStates.KC1;
      state.dx89ShutdownRequested = !state.nodes.wPB01;

      state.coils.KC3 = true;
      state.coils.KC4 = true;
      state.kc3Timer = 30.0;
      state.kc4Timer = 30.0;
      state.contactStates.KC3 = true;
      state.contactStates.KC4 = true;

      state.nodes.w107 = state.nodes.w121;
      state.nodes.w117 = state.nodes.w121;
      state.coils.KM1 = true;
      state.coils.KM2 = true;
      state.contactStates.KM1 = true;
      state.contactStates.KM2 = true;
      state.nodes.w103a = state.nodes.w102;
      state.nodes.w113a = state.nodes.w112;
      state.nodes.w103 = state.acm1Fault ? false : state.nodes.w103a;
      state.nodes.w113 = state.nodes.w113a;
      state.nodes.w110 = state.nodes.w103 || state.nodes.w113;
      state.nodes.w124 = state.nodes.w110 && b.QF24;
      state.nodes.w125 = state.nodes.w110 && b.QF25;
      state.acm1Running = state.nodes.w124 && state.has750V && !state.acm1Fault;
      state.acm2Running = state.nodes.w125 && state.has750V;
      state.acm1ChargingGB1 = state.acm1Running && b.QF1;
      state.acm2ChargingGB2 = state.acm2Running && b.QF2;
      state.nodes.w110b = state.nodes.w110 && b.QF5;
      state.nodes.w209 = state.nodes.w110 && b.QF17;
      state.nodes.w24v = state.nodes.w209;
      state.pvl1Voltage = state.nodes.w110b ? ((state.acm1Running || state.acm2Running) ? 114.5 : 110.0) : 0;
    }
  },
  {
    shortLabel: "09 · KC3/KC4 Count 0→30s · (5s) VCU Stops ACMs → (30s) KM1/KM2 Cut Power (0V)",
    pathLabel: "106a/116a Off → KC3/4 Coils Off → Count 0→30s · [5s] VCU Stops ACM1/2 → [30s] KC3/4 Open → KM1/2 Coils Off → [+1s] KM1/2 Open (0.0V)",
    titleEn: "Step 9: KC3 & KC4 Count 0→30s · VCU Turns Off ACMs (5s) → KM1 & KM2 Cut Battery Power (30s)",
    descEn: "With Wires 106a & 116a dead, off-delay timer coils KC3 & KC4 de-energize (glowing blue, followed ~1s later by their contactors glowing blue) and count from 0 to 30 seconds. At ~5s, VCU turns off ACM1 & ACM2 via software command (PVL1 drops from 114.5V to 110.0V battery). Once the 30s countdown finishes, KC3 & KC4 contacts open (glowing blue), cutting Wires 107 & 117 so KM1 & KM2 coils drop out (glowing blue; VDB3/4 absorb back-EMF); ~1s later, KM1 & KM2 main contactors open, cutting battery power to the ACMs and dropping Main Bus 110 & PVL1 to 0.0V!",
    titleFa: "گام ۹: شمارش ۰ تا ۳۰ ثانیه‌ای KC3/KC4، خاموشی ACMها (۵ ثانیه) و قطع تغذیه توسط KM1/KM2 (۳۰ ثانیه)",
    descFa: "با قطع خطوط 106a و 116a، بوبین تایمرهای KC3 و KC4 بی‌برق شده (درخشش آبی) و شمارش ۰ تا ۳۰ ثانیه آغاز می‌شود. حدود ۵ ثانیه پس از فرمان MVB، مبدل‌های ACM1 و ACM2 با فرمان VCU خاموش می‌شوند (PVL1 از 114.5V به 110.0V باتری می‌رسد). با اتمام ۳۰ ثانیه، تیغه‌های KC3 و KC4 باز شده و برق بوبین‌های KM1 و KM2 (خطوط 107 و 117) قطع می‌شود؛ حدود ۱ ثانیه بعد کنتاکتورهای اصلی KM1 و KM2 باز شده، برق باتری به ACMها قطع می‌گردد و خط 110 و PVL1 صفر می‌شوند.",
    camera: "core",
    apply: () => {
      const b = state.breakers;
      steps[7].apply(STEP_RELAY_DELAY);
      state.coils.KC3 = false;
      state.coils.KC4 = false;

      const elapsedCount = state.stepTimerElapsed;
      const timerExpired = elapsedCount >= 30.0;
      const kmContactsOpened = timerExpired && state.stepPostTimerElapsed >= STEP_RELAY_DELAY;

      state.vcuShutdownElapsed = elapsedCount;

      if (!timerExpired) {
        const rem = Math.max(0.05, 30.0 - elapsedCount);
        state.kc3Timer = rem;
        state.kc4Timer = rem;
        state.contactStates.KC3 = true;
        state.contactStates.KC4 = true;

        // ~5s after MVB signal, VCU turns off ACM1 & ACM2 while KM1 & KM2 remain closed until 30s
        state.vcuAcmShutdown = elapsedCount >= 5.0;

        if (state.vcuAcmShutdown) {
          state.acm1Running = false;
          state.acm2Running = false;
          state.acm1ChargingGB1 = false;
          state.acm2ChargingGB2 = false;
          state.nodes.w103a = state.nodes.w102 && state.contactStates.KM1;
          state.nodes.w113a = state.nodes.w112 && state.contactStates.KM2;
          state.nodes.w103 = state.acm1Fault ? false : state.nodes.w103a;
          state.nodes.w113 = state.nodes.w113a;
          state.nodes.w110 = state.nodes.w103 || state.nodes.w113;
          state.nodes.w124 = state.nodes.w110 && b.QF24;
          state.nodes.w125 = state.nodes.w110 && b.QF25;
          state.nodes.w110b = state.nodes.w110 && b.QF5;
          state.nodes.w209 = state.nodes.w110 && b.QF17;
          state.nodes.w24v = state.nodes.w209;
          state.pvl1Voltage = state.nodes.w110b ? 110.0 : 0;
        }
      } else {
        // 30s elapsed: KC3 & KC4 contacts open -> 107/117 off -> KM1 & KM2 coils off -> (~1s) KM1 & KM2 contacts open
        state.kc3Timer = 0;
        state.kc4Timer = 0;
        state.contactStates.KC3 = false;
        state.contactStates.KC4 = false;
        state.nodes.w107 = false;
        state.nodes.w117 = false;

        state.coils.KM1 = false;
        state.coils.KM2 = false;
        state.contactStates.KM1 = !kmContactsOpened;
        state.contactStates.KM2 = !kmContactsOpened;

        state.nodes.w103a = state.nodes.w102 && state.contactStates.KM1;
        state.nodes.w113a = state.nodes.w112 && state.contactStates.KM2;
        state.nodes.w103 = state.acm1Fault ? false : state.nodes.w103a;
        state.nodes.w113 = state.nodes.w113a;
        state.nodes.w110 = state.nodes.w103 || state.nodes.w113;
        state.nodes.w124 = state.nodes.w110 && b.QF24;
        state.nodes.w125 = state.nodes.w110 && b.QF25;
        state.acm1Running = false;
        state.acm2Running = false;
        state.acm1ChargingGB1 = false;
        state.acm2ChargingGB2 = false;
        state.nodes.w110b = state.nodes.w110 && b.QF5;
        state.nodes.w209 = state.nodes.w110 && b.QF17;
        state.nodes.w24v = state.nodes.w209;
        state.pvl1Voltage = state.nodes.w110b ? 110.0 : 0;
        state.dx89ShutdownRequested = !kmContactsOpened;
        state.vcuAcmShutdown = !kmContactsOpened;
      }
    }
  }
];
