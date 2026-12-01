import type {
  Mechanism,
  MechanismDefinition,
  ParamSpec,
} from "./types";
import { clamp, gainUnits, rpmDisplay } from "./display";

const params: ParamSpec[] = [
  {
    key: "wheelMass",
    label: "Flywheel mass",
    unit: "kg",
    min: 0.2,
    max: 8,
    step: 0.05,
    scale: 1,
    decimals: 2,
    group: "physical",
    hint: "A solid disc of this mass and radius is assumed.",
  },
  {
    key: "wheelRadius",
    label: "Flywheel radius",
    unit: "mm",
    min: 20,
    max: 250,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Disc inertia J = ½ m r², reflected through the gearbox.",
  },
  {
    key: "bearingFriction",
    label: "Bearing friction",
    unit: "mN·m",
    min: 0,
    max: 100,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Coulomb friction torque at the output shaft.",
  },
  {
    key: "dragAt100",
    label: "Air drag @ 100 rad/s",
    unit: "mN·m",
    min: 0,
    max: 1000,
    step: 5,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Quadratic drag τ = c·|ω|·ω, specified by the torque at 100 rad/s.",
  },
  {
    key: "gearRatio",
    label: "Gear ratio",
    unit: "×",
    min: 1,
    max: 20,
    step: 0.5,
    scale: 1,
    decimals: 1,
    group: "drive",
    hint: "Motor turns per output turn. Higher gearing trades speed for torque.",
  },
  {
    key: "efficiency",
    label: "Gearbox efficiency",
    unit: "%",
    min: 30,
    max: 100,
    step: 1,
    scale: 100,
    decimals: 0,
    group: "drive",
    hint: "Applied on power flow; backdriving uses the inverse.",
  },
];

export const flywheel: MechanismDefinition = {
  id: "flywheel",
  name: "Flywheel shooter",
  short: "Flywheel",
  blurb:
    "A spinning disc driven through a gearbox. Aerodynamic drag rises with the square of speed.",
  modes: ["velocity"],
  params,
  defaults: {
    wheelMass: 1.2,
    wheelRadius: 0.08,
    bearingFriction: 0.015,
    dragAt100: 0.25,
    gearRatio: 4,
    efficiency: 0.85,
  },
  initialPosition: 0,
  positionStep: 0.1,
  disturbance: { unit: "N·m", defaultMagnitude: 0.3, maxMagnitude: 2 },
  presets: {
    velocity: {
      target: 800 * (Math.PI / 30),
      targetRange: { min: 0, max: 1500, step: 10 },
      gains: { kp: 0.15, ki: 0.8, kd: 0.001, kf: 0.086 },
      gainRanges: {
        kp: { min: 0, max: 1, step: 0.005 },
        ki: { min: 0, max: 5, step: 0.02 },
        kd: { min: 0, max: 0.05, step: 0.0005 },
        kf: { min: 0, max: 0.4, step: 0.002 },
      },
      gainUnits: gainUnits("angular", "velocity"),
    },
    position: {
      target: 0,
      targetRange: { min: -10, max: 10, step: 0.1 },
      gains: { kp: 2, ki: 1, kd: 0.05, kf: 0.086 },
      gainRanges: {
        kp: { min: 0, max: 10, step: 0.05 },
        ki: { min: 0, max: 10, step: 0.05 },
        kd: { min: 0, max: 1, step: 0.01 },
        kf: { min: 0, max: 0.4, step: 0.002 },
      },
      gainUnits: gainUnits("angular", "position"),
    },
  },
  create(p): Mechanism {
    const mass = Math.max(0.05, p.wheelMass);
    const radius = Math.max(0.005, p.wheelRadius);
    const inertia = 0.5 * mass * radius * radius;
    const dragCoef = Math.max(0, p.dragAt100) / 10_000;
    const gearRatio = Math.max(1, p.gearRatio);
    const efficiency = clamp(p.efficiency, 0.3, 1);
    const bearing = Math.max(0, p.bearingFriction);
    const display = rpmDisplay();

    return {
      id: "flywheel",
      kind: "rotational",
      gearRatio,
      efficiency,
      inertia,
      reflectedRotorFactor: gearRatio * gearRatio,
      forceFactor: 1,
      limits: null,
      initialPosition: 0,
      ...display,
      dynamics(_position, rate) {
        return {
          gravityForce: 0,
          loadForce: -dragCoef * rate * Math.abs(rate),
          coulomb: bearing,
          viscous: 0,
          stopForce: 0,
        };
      },
      gravityForce: () => 0,
    };
  },
};

