import { PIDFController, type PIDFResult } from "./controller";
import { TrapezoidalProfile, type ProfileLimits } from "./profile";
import { motorOutput, voltageForTorque } from "./motor";
import { clamp } from "./mechanisms/display";
import { computeMetrics, lowerBound, type Metrics } from "./metrics";
import type {
  ControlMode,
  GainSet,
  GravityComp,
  Mechanism,
  MotorConfig,
  TermToggles,
} from "./mechanisms/types";

/** Fixed physics step. The frame rate never influences the dynamics. */
export const PHYSICS_DT = 0.001;
/** Simulation-time sample interval for charts and metrics. */
export const HISTORY_SAMPLE_DT = 0.005;
export const HISTORY_SECONDS = 120;
const MAX_STEPS_PER_ADVANCE = 40_000;

export interface DisturbanceSettings {
  /** Generalized force: N·m for rotational mechanisms, N for linear ones. */
  magnitude: number;
  duration: number;
  continuous: boolean;
}

export interface EngineSettings {
  motor: MotorConfig;
  mode: ControlMode;
  gains: GainSet;
  enabled: TermToggles;
  gravity: GravityComp;
  controllerHz: number;
  /** Generalized output units (rad or m). */
  target: number;
  profile: ProfileLimits;
  disturbance: DisturbanceSettings;
}

export interface Terms {
  p: number;
  i: number;
  d: number;
  f: number;
  g: number;
}

export interface Snapshot {
  time: number;
  mode: ControlMode;
  displayPosition: number;
  displayVelocity: number;
  displaySetpoint: number;
  displayCommand: number;
  errorDisplay: number;
  voltage: number;
  current: number;
  terms: Terms;
  saturated: boolean;
  metrics: Metrics;
  disturbanceActive: boolean;
  disturbanceRemaining: number;
  atLimit: boolean;
  gravityForce: number;
  holdVoltage: number;
  mechanismInertia: number;
  totalInertia: number;
  positionUnit: string;
  velocityUnit: string;
  positionDecimals: number;
  velocityDecimals: number;
  limitsDisplay: { min: number; max: number } | null;
  profileActive: boolean;
  /** Simulation time at which the current target episode began. */
  episodeStart: number;
  version: number;
  historyStart: number;
  historyEnd: number;
}

export interface ChartSlice {
  t: number[];
  target: number[];
  command: number[];
  actual: number[];
  error: number[];
  speed: number[];
  voltage: number[];
  current: number[];
  p: number[];
  i: number[];
  d: number[];
  f: number[];
  g: number[];
}

interface History {
  t: number[];
  target: number[];
  command: number[];
  actual: number[];
  error: number[];
  speed: number[];
  voltage: number[];
  current: number[];
  p: number[];
  i: number[];
  d: number[];
  f: number[];
  g: number[];
}

function createHistory(): History {
  return {
    t: [],
    target: [],
    command: [],
    actual: [],
    error: [],
    speed: [],
    voltage: [],
    current: [],
    p: [],
    i: [],
    d: [],
    f: [],
    g: [],
  };
}

function copySettings(settings: EngineSettings): EngineSettings {
  return {
    ...settings,
    motor: { ...settings.motor },
    gains: { ...settings.gains },
    enabled: { ...settings.enabled },
    gravity: { ...settings.gravity },
    profile: { ...settings.profile },
    disturbance: { ...settings.disturbance },
  };
}

export class SimEngine {
  mech: Mechanism;
  settings: EngineSettings;
  time = 0;
  /** Generalized position: rad (rotational) or m (linear). */
  position = 0;
  /** Generalized rate: rad/s or m/s. */
  velocity = 0;
  voltage = 0;
  current = 0;
  terms: Terms = { p: 0, i: 0, d: 0, f: 0, g: 0 };
  saturated = false;

  private pid = new PIDFController();
  private profile: TrapezoidalProfile | null = null;
  private setpoint = 0;
  private setpointVelocity = 0;
  private lastControlTime = 0;
  private nextControlTime = 0;
  private nextLogTime = 0;
  private accumulator = 0;
  private pulseUntil = -1;
  private episodeStart = 0;
  private episodeStartValue = 0;
  private history: History = createHistory();
  private version = 0;

  constructor(mechanism: Mechanism, settings: EngineSettings) {
    this.mech = mechanism;
    this.settings = copySettings(settings);
    this.reset(mechanism, settings);
  }

  reset(mechanism: Mechanism, settings: EngineSettings): void {
    this.mech = mechanism;
    this.settings = copySettings(settings);
    this.time = 0;
    this.position = this.clampPosition(mechanism.initialPosition);
    this.velocity = 0;
    this.voltage = 0;
    this.current = 0;
    this.terms = { p: 0, i: 0, d: 0, f: 0, g: 0 };
    this.saturated = false;
    this.accumulator = 0;
    this.pulseUntil = -1;
    this.history = createHistory();
    this.version = 0;

    const measured = this.measurementSi();
    this.pid.reset(measured);
    this.episodeStart = 0;
    this.episodeStartValue = this.measuredDisplay();
    this.lastControlTime = 0;
    this.nextControlTime = this.controlInterval();
    this.nextLogTime = HISTORY_SAMPLE_DT;

    this.rebuildProfile();
    this.logSample();
    this.control(this.controlInterval());
    this.nextControlTime = this.time + this.controlInterval();
  }

  private controlInterval(): number {
    return 1 / Math.max(10, this.settings.controllerHz);
  }

  private clampPosition(position: number): number {
    const limits = this.mech.limits;
    if (!limits) return position;
    return clamp(position, limits.min, limits.max);
  }

  private clampTarget(target: number): number {
    if (this.settings.mode !== "position") return target;
    const limits = this.mech.limits;
    if (!limits) return target;
    return clamp(target, limits.min, limits.max);
  }

  private measurementSi(): number {
    return this.settings.mode === "position" ? this.position : this.velocity;
  }

  private measuredDisplay(): number {
    return this.settings.mode === "position"
      ? this.mech.toDisplayPosition(this.position)
      : this.mech.toDisplayVelocity(this.velocity);
  }

  private updateReference(): void {
    if (this.settings.mode === "position") {
      const sample = this.profile ? this.profile.sample(this.time) : null;
      this.setpoint = sample ? sample.pos : this.position;
      this.setpointVelocity = sample ? sample.vel : 0;
    } else {
      // Velocity control: the commanded velocity is the feedforward reference.
      this.setpoint = this.settings.target;
      this.setpointVelocity = this.settings.target;
    }
  }

  private rebuildProfile(): void {
    if (this.settings.mode !== "position") {
      this.profile = null;
      this.updateReference();
      return;
    }
    this.profile = new TrapezoidalProfile(
      this.position,
      this.clampTarget(this.settings.target),
      this.settings.profile,
      this.time,
    );
    this.updateReference();
  }

  private restartEpisode(): void {
    this.episodeStart = this.time;
    this.episodeStartValue = this.measuredDisplay();
  }

  setTarget(target: number): void {
    const clamped = this.clampTarget(target);
    if (Math.abs(clamped - this.settings.target) < 1e-12) return;
    this.settings = { ...this.settings, target: clamped };
    this.restartEpisode();
    this.rebuildProfile();
  }

  setMechanism(mechanism: Mechanism): void {
    this.mech = mechanism;
    if (mechanism.limits) {
      this.position = clamp(this.position, mechanism.limits.min, mechanism.limits.max);
    }
    const clampedTarget = this.clampTarget(this.settings.target);
    if (Math.abs(clampedTarget - this.settings.target) > 1e-12) {
      this.settings = { ...this.settings, target: clampedTarget };
      this.restartEpisode();
    }
    this.rebuildProfile();
  }

  updateSettings(next: EngineSettings): void {
    const previous = this.settings;
    if (next.mode !== previous.mode) {
      this.reset(this.mech, next);
      return;
    }

    const targetChanged = Math.abs(next.target - previous.target) > 1e-12;
    const profileChanged =
      next.profile.maxVel !== previous.profile.maxVel ||
      next.profile.maxAcc !== previous.profile.maxAcc;

    this.settings = copySettings(next);

    if (targetChanged) {
      // Copying the settings first would make setTarget() see the new target
      // and return early, so restart and rebuild explicitly here.
      this.settings = {
        ...this.settings,
        target: this.clampTarget(next.target),
      };
      this.restartEpisode();
      this.rebuildProfile();
    } else if (this.settings.mode === "position" && profileChanged) {
      this.rebuildProfile();
    }

    if (Math.abs(next.controllerHz - previous.controllerHz) > 1e-12) {
      this.nextControlTime = this.time + this.controlInterval();
      this.lastControlTime = this.time;
    }
  }

  injectPulse(): void {
    this.pulseUntil = this.time + Math.max(0.05, this.settings.disturbance.duration);
  }

  clearHistory(): void {
    this.history = createHistory();
    this.version = 0;
    this.restartEpisode();
    this.logSample();
  }

  private disturbanceActive(): boolean {
    const d = this.settings.disturbance;
    if (d.magnitude <= 0) return false;
    return d.continuous || this.pulseUntil > this.time;
  }

  /** Holding voltage that exactly cancels gravity at the reference position. */
  private holdingVoltage(): number {
    const reference =
      this.settings.mode === "position" ? this.setpoint : this.position;
    const gravityForce = this.mech.gravityForce(reference);
    const outputTorque = -gravityForce / this.mech.forceFactor;
    return voltageForTorque(
      outputTorque,
      this.settings.motor,
      this.mech.gearRatio,
      this.mech.efficiency,
    );
  }

  private gravityCompVoltage(): number {
    if (!this.settings.gravity.enabled || this.settings.gravity.gain === 0) return 0;
    return this.holdingVoltage() * this.settings.gravity.gain;
  }

  private control(dt: number): void {
    const measured = this.measurementSi();
    this.updateReference();
    const error = this.setpoint - measured;
    const result: PIDFResult = this.pid.update({
      dt,
      error,
      measurement: measured,
      setpointVelocity: this.setpointVelocity,
      gains: this.settings.gains,
      enabled: this.settings.enabled,
      vmax: Math.max(0.1, this.settings.motor.supplyVoltage),
      gravityVoltage: this.gravityCompVoltage(),
    });
    this.voltage = result.voltage;
    this.terms = result.terms;
    this.saturated = result.saturated;
  }

  step(): void {
    if (this.time + 1e-12 >= this.nextControlTime) {
      const dt = Math.max(PHYSICS_DT, this.time - this.lastControlTime);
      this.control(dt);
      this.lastControlTime = this.time;
      this.nextControlTime += this.controlInterval();
      if (this.nextControlTime <= this.time) {
        this.nextControlTime = this.time + this.controlInterval();
      }
    }

    const dynamics = this.mech.dynamics(this.position, this.velocity);
    const inertia = Math.max(
      this.mech.inertia +
        this.settings.motor.rotorInertia * this.mech.reflectedRotorFactor,
      1e-9,
    );
    const motor = motorOutput(
      this.voltage,
      this.velocity,
      this.settings.motor,
      this.mech.gearRatio,
      this.mech.efficiency,
    );
    this.current = motor.current;
    const motorForce = motor.torque * this.mech.forceFactor;

    // Signed generalized forces applied by the environment.
    let appliedForce =
      dynamics.gravityForce + dynamics.loadForce + dynamics.stopForce;
    if (this.disturbanceActive()) {
      const direction = Math.abs(this.velocity) > 1e-9 ? Math.sign(this.velocity) : 0;
      appliedForce -= direction * this.settings.disturbance.magnitude;
    }

    const netDrive = motorForce + appliedForce;
    let acceleration = 0;
    if (Math.abs(this.velocity) <= 1e-7 && Math.abs(netDrive) <= dynamics.coulomb) {
      // Static friction holds the mechanism.
      this.velocity = 0;
    } else {
      const direction =
        Math.abs(this.velocity) > 1e-7
          ? Math.sign(this.velocity)
          : Math.sign(netDrive);
      // Friction always opposes motion (or impending motion at rest).
      const frictionForce = -(
        dynamics.coulomb * direction +
        dynamics.viscous * this.velocity
      );
      acceleration = (netDrive + frictionForce) / inertia;
      const previousVelocity = this.velocity;
      this.velocity += acceleration * PHYSICS_DT;
      if (
        previousVelocity !== 0 &&
        this.velocity * previousVelocity < 0 &&
        Math.abs(netDrive) <=
          dynamics.coulomb + Math.abs(dynamics.viscous * previousVelocity)
      ) {
        // Friction brings the mechanism to rest; it must not push it backwards.
        this.velocity = 0;
      }
    }

    this.position += this.velocity * PHYSICS_DT;
    this.time += PHYSICS_DT;

    if (!Number.isFinite(this.position) || !Number.isFinite(this.velocity)) {
      this.position = this.mech.initialPosition;
      this.velocity = 0;
      this.voltage = 0;
      this.terms = { p: 0, i: 0, d: 0, f: 0, g: 0 };
      this.pid.reset(this.measurementSi());
    }

    if (this.mech.limits) {
      // Fail-safe beyond the compliant end stops: absorb the impact instead of
      // letting a very stiff contact inject energy.
      const span = this.mech.limits.max - this.mech.limits.min;
      const low = this.mech.limits.min - span * 0.04;
      const high = this.mech.limits.max + span * 0.04;
      if (this.position < low) {
        this.position = low;
        this.velocity = 0;
      } else if (this.position > high) {
        this.position = high;
        this.velocity = 0;
      }
    }

    if (this.time + 1e-12 >= this.nextLogTime) {
      this.logSample();
      this.nextLogTime += HISTORY_SAMPLE_DT;
      if (this.nextLogTime <= this.time) this.nextLogTime = this.time + HISTORY_SAMPLE_DT;
    }
  }

  advance(realSeconds: number, speedMultiplier: number): void {
    if (!(realSeconds > 0)) return;
    this.accumulator += realSeconds * Math.max(0.05, speedMultiplier);
    let steps = Math.floor(this.accumulator / PHYSICS_DT + 1e-9);
    if (steps > MAX_STEPS_PER_ADVANCE) {
      steps = MAX_STEPS_PER_ADVANCE;
      this.accumulator = 0;
    } else {
      this.accumulator -= steps * PHYSICS_DT;
    }
    for (let i = 0; i < steps; i++) this.step();
  }

  private logSample(): void {
    const h = this.history;
    const displayPosition = this.mech.toDisplayPosition(this.position);
    const displaySetpoint =
      this.settings.mode === "position"
        ? this.mech.toDisplayPosition(this.setpoint)
        : this.mech.toDisplayVelocity(this.setpoint);
    const displayActual =
      this.settings.mode === "position" ? displayPosition : this.mech.toDisplayVelocity(this.velocity);
    const displayCommand =
      this.settings.mode === "position"
        ? this.mech.toDisplayPosition(this.settings.target)
        : this.mech.toDisplayVelocity(this.settings.target);

    h.t.push(this.time);
    h.target.push(displaySetpoint);
    h.command.push(displayCommand);
    h.actual.push(displayActual);
    h.error.push(displaySetpoint - displayActual);
    h.speed.push(this.mech.toDisplayVelocity(this.velocity));
    h.voltage.push(this.voltage);
    h.current.push(this.current);
    h.p.push(this.terms.p);
    h.i.push(this.terms.i);
    h.d.push(this.terms.d);
    h.f.push(this.terms.f);
    h.g.push(this.terms.g);
    this.version++;

    const maxSamples = Math.round((HISTORY_SECONDS / HISTORY_SAMPLE_DT) * 1.08);
    if (h.t.length > maxSamples) {
      const cut = h.t.length - Math.round(HISTORY_SECONDS / HISTORY_SAMPLE_DT);
      h.t.splice(0, cut);
      h.target.splice(0, cut);
      h.command.splice(0, cut);
      h.actual.splice(0, cut);
      h.error.splice(0, cut);
      h.speed.splice(0, cut);
      h.voltage.splice(0, cut);
      h.current.splice(0, cut);
      h.p.splice(0, cut);
      h.i.splice(0, cut);
      h.d.splice(0, cut);
      h.f.splice(0, cut);
      h.g.splice(0, cut);
    }
  }

  private metrics(): Metrics {
    const targetDisplay =
      this.settings.mode === "position"
        ? this.mech.toDisplayPosition(this.settings.target)
        : this.mech.toDisplayVelocity(this.settings.target);
    return computeMetrics(
      {
        t: this.history.t,
        actual: this.history.actual,
        velocity: this.history.speed,
        voltage: this.history.voltage,
        current: this.history.current,
      },
      this.episodeStart,
      this.episodeStartValue,
      targetDisplay,
    );
  }

  snapshot(): Snapshot {
    const limits = this.mech.limits;
    const gravityForce = this.mech.gravityForce(
      this.settings.mode === "position" ? this.setpoint : this.position,
    );
    const holdVoltage = voltageForTorque(
      -gravityForce / this.mech.forceFactor,
      this.settings.motor,
      this.mech.gearRatio,
      this.mech.efficiency,
    );
    return {
      time: this.time,
      mode: this.settings.mode,
      displayPosition: this.mech.toDisplayPosition(this.position),
      displayVelocity: this.mech.toDisplayVelocity(this.velocity),
      displaySetpoint:
        this.settings.mode === "position"
          ? this.mech.toDisplayPosition(this.setpoint)
          : this.mech.toDisplayVelocity(this.setpoint),
      displayCommand:
        this.settings.mode === "position"
          ? this.mech.toDisplayPosition(this.settings.target)
          : this.mech.toDisplayVelocity(this.settings.target),
      errorDisplay:
        this.settings.mode === "position"
          ? this.mech.toDisplayPosition(this.setpoint - this.position)
          : this.mech.toDisplayVelocity(this.setpoint - this.velocity),
      voltage: this.voltage,
      current: this.current,
      terms: { ...this.terms },
      saturated: this.saturated,
      metrics: this.metrics(),
      disturbanceActive: this.disturbanceActive(),
      disturbanceRemaining: this.settings.disturbance.continuous
        ? Infinity
        : Math.max(0, this.pulseUntil - this.time),
      atLimit: limits
        ? this.position <= limits.min + (limits.max - limits.min) * 0.002 ||
          this.position >= limits.max - (limits.max - limits.min) * 0.002
        : false,
      gravityForce,
      holdVoltage,
      mechanismInertia: this.mech.inertia,
      totalInertia:
        this.mech.inertia +
        this.settings.motor.rotorInertia * this.mech.reflectedRotorFactor,
      positionUnit: this.mech.positionUnit,
      velocityUnit: this.mech.velocityUnit,
      positionDecimals: this.mech.positionDecimals,
      velocityDecimals: this.mech.velocityDecimals,
      limitsDisplay: limits
        ? {
            min: this.mech.toDisplayPosition(limits.min),
            max: this.mech.toDisplayPosition(limits.max),
          }
        : null,
      profileActive: this.profile
        ? this.time < this.profile.tStart + this.profile.duration
        : false,
      episodeStart: this.episodeStart,
      version: this.version,
      historyStart: this.history.t.length ? this.history.t[0] : 0,
      historyEnd: this.history.t.length ? this.history.t[this.history.t.length - 1] : 0,
    };
  }

  getSlice(fromTime: number, toTime: number): ChartSlice {
    const h = this.history;
    const i0 = lowerBound(h.t, fromTime);
    const i1 = Math.max(i0, lowerBound(h.t, toTime));
    const cut = <T,>(arr: T[]): T[] => arr.slice(i0, i1);
    return {
      t: cut(h.t),
      target: cut(h.target),
      command: cut(h.command),
      actual: cut(h.actual),
      error: cut(h.error),
      speed: cut(h.speed),
      voltage: cut(h.voltage),
      current: cut(h.current),
      p: cut(h.p),
      i: cut(h.i),
      d: cut(h.d),
      f: cut(h.f),
      g: cut(h.g),
    };
  }

  getHistoryBounds(): { start: number; end: number; count: number } {
    const n = this.history.t.length;
    return {
      start: n ? this.history.t[0] : this.time,
      end: n ? this.history.t[n - 1] : this.time,
      count: n,
    };
  }
}
