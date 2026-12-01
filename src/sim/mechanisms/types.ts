/**
 * Shared types for the PIDF Lab simulation core.
 *
 * Each mechanism is simulated in its own generalized output coordinate q:
 *   rotational mechanisms  q = angle (rad), q̇ = rad/s, force = torque (N·m)
 *   linear mechanisms      q = position (m), q̇ = m/s,   force = force (N)
 *
 * The mechanism exposes the generalized inertia, the factor that turns motor
 * output torque into generalized force, and the factor that reflects rotor
 * inertia into generalized inertia. This keeps the physics honest for
 * belt-driven and wheel-driven axes instead of treating shaft angle as
 * distance.
 *
 * Display units (deg, mm, RPM, m/s) exist only in the presentation layer.
 */

export type MechanismId =
  | "flywheel"
  | "slide"
  | "arm"
  | "turret"
  | "intake"
  | "drivetrain";

export type ControlMode = "position" | "velocity";
export type MechanismKind = "rotational" | "linear";

export interface MotorConfig {
  /** Supply voltage available to the motor controller (V). */
  supplyVoltage: number;
  /** Terminal resistance (Ω). */
  resistance: number;
  /** Torque constant (N·m/A). */
  kt: number;
  /** Back-EMF constant (V·s/rad). */
  ke: number;
  /** Rotor inertia (kg·m²). */
  rotorInertia: number;
}

export interface GainSet {
  kp: number;
  ki: number;
  kd: number;
  kf: number;
}

export type GainKey = keyof GainSet;

export interface GainRange {
  min: number;
  max: number;
  step: number;
}

export type GainRanges = Record<GainKey, GainRange>;

export interface TermToggles {
  p: boolean;
  i: boolean;
  d: boolean;
  f: boolean;
}

export interface GravityComp {
  enabled: boolean;
  gain: number;
}

/** A mechanism parameter, described for display and editing. */
export interface ParamSpec {
  key: string;
  label: string;
  unit: string;
  /** Range and step are expressed in display units. */
  min: number;
  max: number;
  step: number;
  /** display = SI * scale */
  scale: number;
  decimals: number;
  group?: "physical" | "drive";
  hint?: string;
  /** Changing this parameter is a physically meaningful live disturbance. */
  live?: boolean;
}

export interface SelectSpec {
  key: string;
  label: string;
  options: { value: number; label: string; hint?: string }[];
  hint?: string;
}

export interface MechanismLimits {
  min: number;
  max: number;
}

export interface MechanismDynamics {
  /** Generalized force exerted by gravity at this state. */
  gravityForce: number;
  /** Other non-friction load (aero, piece load), already signed. */
  loadForce: number;
  /** Coulomb friction magnitude. */
  coulomb: number;
  /** Viscous friction coefficient. */
  viscous: number;
  /** End-stop contact force at this state. */
  stopForce: number;
}

export interface Mechanism {
  id: MechanismId;
  kind: MechanismKind;
  gearRatio: number;
  efficiency: number;
  /** Generalized inertia: kg·m² (rotational) or kg (linear). */
  inertia: number;
  /** Multiplier for motor rotor inertia: G² for rotational, G²/r² for linear. */
  reflectedRotorFactor: number;
  /** Generalized force per unit output torque: 1 or 1/r. */
  forceFactor: number;
  limits: MechanismLimits | null;
  /** Position at reset, in generalized units. */
  initialPosition: number;
  dynamics(position: number, rate: number): MechanismDynamics;
  gravityForce(position: number): number;
  toDisplayPosition(si: number): number;
  toSiPosition(display: number): number;
  toDisplayVelocity(si: number): number;
  toSiVelocity(display: number): number;
  positionUnit: string;
  velocityUnit: string;
  positionDecimals: number;
  velocityDecimals: number;
}

export interface ModePreset {
  /** Default target in generalized units. */
  target: number;
  /** Target input bounds in display units. */
  targetRange: { min: number; max: number; step: number };
  gains: GainSet;
  gainRanges: GainRanges;
  gainUnits: Record<GainKey, string>;
  /** Motion-profile bounds in display units (position mode only). */
  profileRange?: {
    maxVel: { min: number; max: number; step: number };
    maxAcc: { min: number; max: number; step: number };
  };
  /** Motion-profile defaults in generalized units (position mode only). */
  profile?: { maxVel: number; maxAcc: number };
}

export interface MechanismDefinition {
  id: MechanismId;
  name: string;
  short: string;
  blurb: string;
  modes: ControlMode[];
  params: ParamSpec[];
  select?: SelectSpec;
  /** Default parameter values in SI units. */
  defaults: Record<string, number>;
  initialPosition: number;
  /** Position target step in display units. */
  positionStep: number;
  disturbance: {
    unit: string;
    defaultMagnitude: number;
    maxMagnitude: number;
  };
  presets: Record<ControlMode, ModePreset>;
  create(params: Record<string, number>): Mechanism;
}
