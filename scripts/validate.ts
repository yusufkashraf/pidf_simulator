/**
 * Headless validation for the PIDF Lab simulation core.
 * Run with:  bun run scripts/validate.ts
 */
import { SimEngine } from "../src/sim/engine";
import type {
  ControlMode,
  GainSet,
  MechanismId,
  MotorConfig,
  TermToggles,
} from "../src/sim/mechanisms/types";
import { createMechanism } from "../src/sim/mechanisms/index";
import { buildSettings, createMechState, DEFAULT_MOTOR } from "../src/sim/uiState";

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

interface Overrides {
  params?: Record<string, number>;
  gains?: Partial<GainSet>;
  enabled?: Partial<TermToggles>;
  target?: number;
  motor?: Partial<MotorConfig>;
  gravity?: { enabled?: boolean; gain?: number };
  profile?: { maxVel: number; maxAcc: number };
  controllerHz?: number;
  mode?: ControlMode;
  disturbance?: number;
}

function build(id: MechanismId, o: Overrides = {}): SimEngine {
  const state = createMechState(id);
  if (o.mode) state.mode = o.mode;
  if (o.params) state.params = { ...state.params, ...o.params };
  if (o.target !== undefined) state.targets[state.mode] = o.target;
  if (o.gains) state.gains[state.mode] = { ...state.gains[state.mode], ...o.gains };
  if (o.enabled) state.enabled = { ...state.enabled, ...o.enabled };
  if (o.gravity) state.gravity = { ...state.gravity, ...o.gravity };
  if (o.profile) state.profile = { ...state.profile, ...o.profile };
  if (o.disturbance !== undefined) state.disturbanceMagnitude = o.disturbance;
  const motor = { ...DEFAULT_MOTOR, ...o.motor };
  const settings = buildSettings({
    state,
    motor,
    controllerHz: o.controllerHz ?? 200,
    disturbanceDuration: 0.4,
    disturbanceContinuous: false,
  });
  return new SimEngine(createMechanism(id, state.params), settings);
}

function sim(engine: SimEngine, seconds: number) {
  for (let i = 0; i < Math.max(1, Math.round(seconds / 0.1)); i++) engine.advance(0.1, 1);
}

function traceError(engine: SimEngine, fromTime = 0) {
  const b = engine.getHistoryBounds();
  const slice = engine.getSlice(fromTime, b.end);
  return slice.error.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
}

function fmt(value: number, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : String(value);
}

function describe(engine: SimEngine) {
  const s = engine.snapshot();
  const m = s.metrics;
  return (
    `actual ${s.mode === "position" ? s.displayPosition.toFixed(2) : s.displayVelocity.toFixed(2)} ` +
    `${s.mode === "position" ? s.positionUnit : s.velocityUnit}, cmd ${s.displayCommand.toFixed(1)}, ` +
    `rise ${m.riseTime === null ? "—" : m.riseTime.toFixed(3)} s, OS ${fmt(m.overshootPct ?? NaN, 1)}%, ` +
    `settle ${m.settlingTime === null ? "—" : m.settlingTime.toFixed(3) + " s"}, SS ${fmt(m.steadyStateError ?? NaN, 2)}, ` +
    `peakI ${fmt(m.peakCurrent ?? NaN, 1)} A, maxV ${fmt(m.maxVoltage ?? NaN, 2)} V`
  );
}

console.log("\n=== Determinism ===");
{
  const a = build("flywheel");
  const b = build("flywheel");
  a.advance(1.0, 1);
  for (let i = 0; i < 100; i++) b.advance(0.01, 1);
  check(
    "same trajectory for different frame chunking",
    Math.abs(a.position - b.position) < 1e-12 && Math.abs(a.velocity - b.velocity) < 1e-12,
  );
  const c = build("turret");
  const d = build("turret");
  sim(c, 2);
  sim(d, 2);
  check("repeatable runs", Math.abs(c.position - d.position) < 1e-12);
}

console.log("\n=== Default responses ===");
{
  const cases: [MechanismId, number][] = [
    ["flywheel", 3],
    ["slide", 4],
    ["arm", 4],
    ["turret", 4],
    ["intake", 3],
    ["drivetrain", 4],
  ];
  for (const [id, seconds] of cases) {
    const e = build(id);
    sim(e, seconds);
    const s = e.snapshot();
    const m = s.metrics;
    console.log(`  ${id.padEnd(11)} ${describe(e)}`);
    const measured = s.mode === "position" ? s.displayPosition : s.displayVelocity;
    const tolerance = s.mode === "position" ? Math.max(1, Math.abs(s.displayCommand) * 0.01) : Math.abs(s.displayCommand) * 0.02;
    check(`${id} converges with defaults`, Math.abs(measured - s.displayCommand) <= tolerance && m.settled);
    check(`${id} respects the supply voltage`, (m.maxVoltage ?? 99) <= 12.0001);
  }
}

console.log("\n=== Flywheel inertia ===");
{
  const light = build("flywheel");
  const heavy = build("flywheel", { params: { wheelMass: 4.8 } });
  sim(light, 0.2);
  sim(heavy, 0.2);
  console.log(
    `  1.2 kg: ${light.snapshot().displayVelocity.toFixed(0)} RPM | 4.8 kg: ${heavy.snapshot().displayVelocity.toFixed(0)} RPM at 0.2 s`,
  );
  check(
    "higher flywheel inertia accelerates more slowly",
    heavy.snapshot().displayVelocity < light.snapshot().displayVelocity * 0.85,
  );
}

console.log("\n=== Slide: gravity, mass, stops ===");
{
  const vertical = build("slide");
  sim(vertical, 3);
  const v = vertical.snapshot();
  console.log(
    `  vertical: ${v.displayPosition.toFixed(2)} mm / ${v.displayCommand.toFixed(0)} mm, hold ${v.holdVoltage.toFixed(2)} V, applied ${v.voltage.toFixed(2)} V, ${describe(vertical)}`,
  );
  check("vertical slide needs voltage against gravity", v.holdVoltage > 0.5);
  check("vertical slide holds its target", Math.abs(v.displayPosition - v.displayCommand) < 1 && v.metrics.settled);
  check("the controller supplies the holding voltage", v.voltage > 0.4);

  const horizontal = build("slide", { params: { orientation: 0 } });
  sim(horizontal, 3);
  const h = horizontal.snapshot();
  check(
    "horizontal slide needs almost no holding voltage",
    h.holdVoltage < 0.01 && Math.abs(h.displayPosition - h.displayCommand) < 1,
    `hold ${h.holdVoltage.toFixed(3)} V, actual ${h.displayPosition.toFixed(1)} mm`,
  );

  const light = build("slide");
  const heavy = build("slide", { params: { addedMass: 20 } });
  sim(light, 3);
  sim(heavy, 3);
  console.log(
    `  peak current 4 kg: ${fmt(light.snapshot().metrics.peakCurrent ?? NaN, 1)} A | 24 kg: ${fmt(heavy.snapshot().metrics.peakCurrent ?? NaN, 1)} A`,
  );
  check(
    "more mass draws more current",
    (heavy.snapshot().metrics.peakCurrent ?? 0) > (light.snapshot().metrics.peakCurrent ?? 0) * 1.3,
  );

  const stop = build("slide", {
    target: 0.6,
    profile: { maxVel: 1.5, maxAcc: 10 },
    gains: { kp: 1500, ki: 800, kd: 5 },
  });
  sim(stop, 3);
  const st = stop.snapshot();
  const b = stop.getHistoryBounds();
  const slice = stop.getSlice(0, b.end);
  const peakSpeed = slice.speed.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  console.log(
    `  aggressive move to 600 mm: final ${st.displayPosition.toFixed(1)} mm, peak speed ${peakSpeed.toFixed(0)} mm/s, limit ${st.atLimit}`,
  );
  check(
    "hard stops contain an aggressive move",
    st.displayPosition <= 600.5 && peakSpeed < 2500 && Number.isFinite(st.displayPosition),
  );
}

console.log("\n=== Arm gravity ===");
{
  const mech = createMechanism("arm", createMechState("arm").params);
  const at0 = mech.gravityForce(0);
  const at60 = mech.gravityForce((60 * Math.PI) / 180);
  const at90 = mech.gravityForce(Math.PI / 2);
  console.log(`  τ_g(0°) ${at0.toFixed(2)}, τ_g(60°) ${at60.toFixed(2)}, τ_g(90°) ${at90.toFixed(3)} N·m`);
  check(
    "arm gravity torque changes with angle and vanishes when vertical",
    Math.abs(at0) > Math.abs(at60) && Math.abs(at60) > Math.abs(at90) && Math.abs(at90) < 0.01,
  );
  const arm = build("arm");
  sim(arm, 4);
  const a = arm.snapshot();
  check("arm reaches its default angle", Math.abs(a.displayPosition - a.displayCommand) < 1, `${a.displayPosition.toFixed(1)}°`);
}

console.log("\n=== Term toggles ===");
{
  const base = build("slide", { enabled: { p: false } });
  sim(base, 1);
  check("disabling P gives exactly zero P contribution", base.terms.p === 0);
  const noP = build("slide", { enabled: { p: false }, gains: { kp: 800, ki: 400, kd: 5, kf: 4.3 } });
  const withP = build("slide");
  sim(noP, 1);
  sim(withP, 1);
  console.log(
    `  no P: ${noP.snapshot().displayPosition.toFixed(1)} mm | with P: ${withP.snapshot().displayPosition.toFixed(1)} mm at 1 s`,
  );
  check("removing P removes proportional drive", withP.snapshot().displayPosition > noP.snapshot().displayPosition + 5);

  const slideNoI = build("slide", { enabled: { i: false } });
  const slideI = build("slide");
  sim(slideNoI, 4);
  sim(slideI, 4);
  const ssNoI = Math.abs(slideNoI.snapshot().metrics.steadyStateError ?? 0);
  const ssI = Math.abs(slideI.snapshot().metrics.steadyStateError ?? 0);
  console.log(`  vertical slide SS error: I off ${ssNoI.toFixed(2)} mm | I on ${ssI.toFixed(2)} mm`);
  check("removing I leaves a persistent error under gravity", ssNoI > ssI + 1);
  check("disabling I gives exactly zero I contribution", slideNoI.terms.i === 0);

  const slideD = build("slide", { enabled: { d: false } });
  const slideDOn = build("slide");
  sim(slideD, 4);
  sim(slideDOn, 4);
  const trackD = traceError(slideD);
  const trackDon = traceError(slideDOn);
  console.log(`  max tracking error: D off ${trackD.toFixed(2)} mm | D on ${trackDon.toFixed(2)} mm`);
  check("removing D changes the transient", Math.abs(trackD - trackDon) > 0.5);
  check("disabling D gives exactly zero D contribution", slideD.terms.d === 0);

  const fOn = build("flywheel", { enabled: { p: false, i: false, d: false, f: true } });
  const fOff = build("flywheel", { enabled: { p: false, i: false, d: false, f: false } });
  sim(fOn, 2);
  sim(fOff, 2);
  console.log(
    `  feedforward only: F on ${fOn.snapshot().displayVelocity.toFixed(0)} RPM | F off ${fOff.snapshot().displayVelocity.toFixed(0)} RPM`,
  );
  check("feedforward alone drives the motor", fOn.snapshot().displayVelocity > 300 && fOff.snapshot().displayVelocity === 0);
  check("disabling F gives exactly zero F contribution", fOff.terms.f === 0);

  const gc = build("slide", { gravity: { enabled: true, gain: 1 } });
  sim(gc, 0.5);
  const g = gc.snapshot();
  console.log(`  gravity comp ${g.terms.g.toFixed(2)} V, required hold ${g.holdVoltage.toFixed(2)} V`);
  check("gravity compensation is separate from F and near the hold voltage", g.terms.g > 0.5 && Math.abs(g.terms.g - g.holdVoltage) < 0.05);
}

console.log("\n=== Voltage ===");
{
  const low = build("flywheel", { motor: { supplyVoltage: 6 }, target: 1900 * (Math.PI / 30) });
  const high = build("flywheel", { motor: { supplyVoltage: 24 }, target: 1900 * (Math.PI / 30) });
  sim(low, 4);
  sim(high, 4);
  console.log(
    `  6 V: ${low.snapshot().displayVelocity.toFixed(0)} RPM | 24 V: ${high.snapshot().displayVelocity.toFixed(0)} RPM`,
  );
  check("more supply voltage raises achievable speed", high.snapshot().displayVelocity > low.snapshot().displayVelocity * 2.5);
}

console.log("\n=== Live target changes ===");
{
  const e = build("slide");
  sim(e, 1.6);
  const before = e.snapshot();
  const nextState = createMechState("slide");
  nextState.targets.position = 0.5;
  const settings = buildSettings({
    state: nextState,
    motor: DEFAULT_MOTOR,
    controllerHz: 200,
    disturbanceDuration: 0.4,
    disturbanceContinuous: false,
  });
  e.updateSettings(settings);
  sim(e, 1.6);
  const after = e.snapshot();
  console.log(
    `  before ${before.displayPosition.toFixed(1)} mm, command ${after.displayCommand.toFixed(0)} mm, actual ${after.displayPosition.toFixed(1)} mm, episode starts ${after.episodeStart.toFixed(2)} s`,
  );
  check("a live target change is applied", Math.abs(after.displayCommand - 500) < 1);
  check(
    "a live target change moves the axis",
    Math.abs(after.displayPosition - 500) < 2,
  );
  check("a live target change restarts the episode", after.episodeStart > 1.5);
}

console.log("\n=== Instability, saturation, windup ===");
{
  const wild = build("slide", {
    gains: { kp: 3000, ki: 2000, kd: 0 },
    enabled: { d: false },
    target: 0.6,
    profile: { maxVel: 2, maxAcc: 20 },
    // A slower loop is a real, reachable configuration and reveals the
    // instability that a 200 Hz loop can mask at the same gains.
    controllerHz: 100,
  });
  sim(wild, 2);
  const w = wild.snapshot();
  const b = wild.getHistoryBounds();
  const tail = wild.getSlice(b.end - 0.8, b.end);
  let min = Infinity;
  let max = -Infinity;
  for (const v of tail.actual) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  console.log(
    `  max gains @ 100 Hz, D off: p2p(last 0.8s) ${(max - min).toFixed(2)} mm, settled ${w.metrics.settled}, maxV ${fmt(w.metrics.maxVoltage ?? NaN, 2)}`,
  );
  check("excessive gains can oscillate", (max - min) > 2 || !w.metrics.settled);
  check("voltage never exceeds the supply", (w.metrics.maxVoltage ?? 99) <= 12.0001);

  const windup = build("slide", {
    target: 0.6,
    params: { addedMass: 25 },
    enabled: { p: true, i: true, d: false, f: false },
    gains: { kp: 100, ki: 1500, kd: 0 },
  });
  let maxI = 0;
  let maxV = 0;
  for (let i = 0; i < 60; i++) {
    windup.advance(0.1, 1);
    maxI = Math.max(maxI, Math.abs(windup.terms.i));
    maxV = Math.max(maxV, Math.abs(windup.voltage));
  }
  console.log(`  windup: max |I| ${maxI.toFixed(2)} V, max |V| ${maxV.toFixed(2)} V`);
  check("integral anti-windup bounds the I contribution", maxI <= 12.001);
  check("output stays within the supply", maxV <= 12.001);
}

console.log("\n=== Disturbance ===");
{
  const e = build("flywheel", { disturbance: 0.5 });
  sim(e, 3);
  const before = e.snapshot().displayVelocity;
  e.injectPulse();
  sim(e, 0.15);
  const during = e.snapshot();
  sim(e, 2.5);
  const after = e.snapshot();
  console.log(
    `  speed before ${before.toFixed(1)}, during ${during.displayVelocity.toFixed(1)} (${during.current.toFixed(1)} A), after ${after.displayVelocity.toFixed(1)} RPM`,
  );
  check("a load pulse slows the flywheel", during.displayVelocity < before - 10);
  check("the controller recovers", Math.abs(after.displayVelocity - after.displayCommand) < 5);
}

console.log("\n=== Controller rate ===");
{
  for (const hz of [50, 100, 200, 500]) {
    const e = build("slide", { controllerHz: hz });
    sim(e, 4);
    const s = e.snapshot();
    console.log(
      `  ${hz} Hz: actual ${s.displayPosition.toFixed(1)} mm, settled ${s.metrics.settled}, maxV ${fmt(s.metrics.maxVoltage ?? NaN, 2)}`,
    );
    check(`${hz} Hz stays finite`, Number.isFinite(s.displayPosition));
  }
}

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}\n`);
process.exitCode = failures === 0 ? 0 : 1;
