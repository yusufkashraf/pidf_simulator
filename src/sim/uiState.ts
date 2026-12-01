import { getDefinition, MECHANISMS } from "./mechanisms";
import type {
  ControlMode,
  GainSet,
  GravityComp,
  MechanismId,
  MotorConfig,
  ParamSpec,
  TermToggles,
} from "./mechanisms/types";
import type { EngineSettings } from "./engine";
import type { ProfileLimits } from "./profile";

export const DEFAULT_MOTOR: MotorConfig = {
  supplyVoltage: 12,
  resistance: 0.12,
  kt: 0.0215,
  ke: 0.0215,
  rotorInertia: 8e-5,
};

export interface MotorParamSpec {
  key: keyof MotorConfig;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  scale: number;
  decimals: number;
  hint?: string;
}

export const MOTOR_PARAMS: MotorParamSpec[] = [
  {
    key: "supplyVoltage",
    label: "Supply voltage",
    unit: "V",
    min: 3,
    max: 24,
    step: 0.5,
    scale: 1,
    decimals: 1,
    hint: "Hard limit on controller output. The controller saturates here.",
  },
  {
    key: "resistance",
    label: "Terminal resistance",
    unit: "Ω",
    min: 0.02,
    max: 1,
    step: 0.005,
    scale: 1,
    decimals: 3,
  },
  {
    key: "kt",
    label: "Torque constant",
    unit: "mN·m/A",
    min: 5,
    max: 80,
    step: 0.5,
    scale: 1000,
    decimals: 1,
    hint: "τ = Kt·i.",
  },
  {
    key: "ke",
    label: "Back-EMF constant",
    unit: "V·s/rad",
    min: 0.005,
    max: 0.08,
    step: 0.0005,
    scale: 1,
    decimals: 4,
    hint: "V = R·i + Ke·ω. Ke = Kt in SI for an ideal motor.",
  },
  {
    key: "rotorInertia",
    label: "Rotor inertia",
    unit: "g·cm²",
    min: 20,
    max: 5000,
    step: 10,
    scale: 1e7,
    decimals: 0,
    hint: "Reflected through the gearbox as J_rotor · G².",
  },
];

export interface MechUiState {
  params: Record<string, number>;
  mode: ControlMode;
  targets: Record<ControlMode, number>;
  gains: Record<ControlMode, GainSet>;
  profile: ProfileLimits;
  enabled: TermToggles;
  gravity: GravityComp;
  disturbanceMagnitude: number;
}

export type MechStates = Record<MechanismId, MechUiState>;

export function createMechState(id: MechanismId): MechUiState {
  const def = getDefinition(id);
  const mode = def.modes[0];
  const targetRecord = {} as Record<ControlMode, number>;
  const gainRecord = {} as Record<ControlMode, GainSet>;
  (Object.keys(def.presets) as ControlMode[]).forEach((key) => {
    targetRecord[key] = def.presets[key].target;
    gainRecord[key] = { ...def.presets[key].gains };
  });
  return {
    params: { ...def.defaults },
    mode,
    targets: targetRecord,
    gains: gainRecord,
    profile: def.presets.position.profile ?? { maxVel: 1, maxAcc: 2 },
    enabled: { p: true, i: true, d: true, f: true },
    gravity: { enabled: false, gain: 1 },
    disturbanceMagnitude: def.disturbance.defaultMagnitude,
  };
}

export function createInitialMechStates(): MechStates {
  const states = {} as MechStates;
  for (const def of MECHANISMS) states[def.id] = createMechState(def.id);
  return states;
}

export function buildSettings(args: {
  state: MechUiState;
  motor: MotorConfig;
  controllerHz: number;
  disturbanceDuration: number;
  disturbanceContinuous: boolean;
}): EngineSettings {
  const { state, motor, controllerHz, disturbanceDuration, disturbanceContinuous } = args;
  return {
    motor,
    mode: state.mode,
    gains: state.gains[state.mode],
    enabled: state.enabled,
    gravity: state.gravity,
    controllerHz,
    target: state.targets[state.mode],
    profile: state.profile,
    disturbance: {
      magnitude: state.disturbanceMagnitude,
      duration: disturbanceDuration,
      continuous: disturbanceContinuous,
    },
  };
}

export function paramDisplayValue(spec: ParamSpec, siValue: number): number {
  return siValue * spec.scale;
}

export function paramSiValue(spec: ParamSpec, displayValue: number): number {
  return displayValue / spec.scale;
}
