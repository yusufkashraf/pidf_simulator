import type { Mechanism, MechanismDefinition, ParamSpec } from "./types";
import { DEG_TO_RAD, clamp, degreeDisplay, gainUnits } from "./display";

const params: ParamSpec[] = [
  {
    key: "baseInertia",
    label: "Turret inertia",
    unit: "10⁻³ kg·m²",
    min: 2,
    max: 500,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Structure and gearing inertia about the yaw axis.",
  },
  {
    key: "attachedMass",
    label: "Attached mass",
    unit: "kg",
    min: 0,
    max: 12,
    step: 0.05,
    scale: 1,
    decimals: 2,
    group: "physical",
  },
  {
    key: "mountRadius",
    label: "Mount radius",
    unit: "mm",
    min: 20,
    max: 400,
    step: 5,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Attached mass inertia = m·r².",
  },
  {
    key: "frictionTorque",
    label: "Bearing friction",
    unit: "mN·m",
    min: 0,
    max: 1000,
    step: 5,
    scale: 1000,
    decimals: 0,
    group: "physical",
  },
  {
    key: "damping",
    label: "Viscous damping",
    unit: "mN·m·s/rad",
    min: 0,
    max: 500,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
  },
  {
    key: "minAngle",
    label: "Lower limit",
    unit: "deg",
    min: -180,
    max: 180,
    step: 1,
    scale: 180 / Math.PI,
    decimals: 0,
    group: "physical",
  },
  {
    key: "maxAngle",
    label: "Upper limit",
    unit: "deg",
    min: -180,
    max: 180,
    step: 1,
    scale: 180 / Math.PI,
    decimals: 0,
    group: "physical",
  },
  {
    key: "gearRatio",
    label: "Gear ratio",
    unit: "×",
    min: 1,
    max: 80,
    step: 1,
    scale: 1,
    decimals: 0,
    group: "drive",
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
  },
];

export const turret: MechanismDefinition = {
  id: "turret",
  name: "Turret",
  short: "Turret",
  blurb:
    "A yaw axis with an off-axis mass. Gravity does no work about a vertical axis, so inertia and friction dominate.",
  modes: ["position"],
  params,
  defaults: {
    baseInertia: 0.02,
    attachedMass: 1.5,
    mountRadius: 0.15,
    frictionTorque: 0.05,
    damping: 0.03,
    minAngle: -135 * DEG_TO_RAD,
    maxAngle: 135 * DEG_TO_RAD,
    gearRatio: 25,
    efficiency: 0.8,
  },
  initialPosition: 0,
  positionStep: 1,
  disturbance: { unit: "N·m", defaultMagnitude: 1.5, maxMagnitude: 10 },
  presets: {
    position: {
      target: 90 * DEG_TO_RAD,
      targetRange: { min: -135, max: 135, step: 1 },
      gains: { kp: 25, ki: 10, kd: 0.3, kf: 0.54 },
      gainRanges: {
        kp: { min: 0, max: 100, step: 0.5 },
        ki: { min: 0, max: 60, step: 0.5 },
        kd: { min: 0, max: 2, step: 0.02 },
        kf: { min: 0, max: 2, step: 0.01 },
      },
      gainUnits: gainUnits("angular", "position"),
      profileRange: {
        maxVel: { min: 10, max: 600, step: 5 },
        maxAcc: { min: 50, max: 2000, step: 25 },
      },
      profile: { maxVel: 3.1, maxAcc: 10.5 },
    },
    velocity: {
      target: 180 * DEG_TO_RAD,
      targetRange: { min: -600, max: 600, step: 5 },
      gains: { kp: 1.0, ki: 3, kd: 0.02, kf: 0.54 },
      gainRanges: {
        kp: { min: 0, max: 8, step: 0.05 },
        ki: { min: 0, max: 30, step: 0.25 },
        kd: { min: 0, max: 0.4, step: 0.005 },
        kf: { min: 0, max: 2, step: 0.01 },
      },
      gainUnits: gainUnits("angular", "velocity"),
    },
  },
  create(p): Mechanism {
    const baseInertia = Math.max(0.0005, p.baseInertia);
    const attachedMass = Math.max(0, p.attachedMass);
    const mountRadius = Math.max(0.005, p.mountRadius);
    const inertia = baseInertia + attachedMass * mountRadius * mountRadius;
    const friction = Math.max(0, p.frictionTorque);
    const damping = Math.max(0, p.damping);
    const lower = Math.min(p.minAngle, p.maxAngle);
    const upper = Math.max(p.minAngle, p.maxAngle);
    const gearRatio = Math.max(1, p.gearRatio);
    const efficiency = clamp(p.efficiency, 0.3, 1);
    const stopK = 2000;
    const stopC = 2 * 0.8 * Math.sqrt(stopK * Math.max(inertia, 0.001));
    const display = degreeDisplay();

    return {
      id: "turret",
      kind: "rotational",
      gearRatio,
      efficiency,
      inertia,
      reflectedRotorFactor: gearRatio * gearRatio,
      forceFactor: 1,
      limits: { min: lower, max: upper },
      initialPosition: clamp(0, lower, upper),
      ...display,
      dynamics(position, rate) {
        let stopForce = 0;
        if (position > upper) {
          stopForce = -(stopK * (position - upper) + stopC * rate);
        } else if (position < lower) {
          stopForce = stopK * (lower - position) - stopC * rate;
        }
        return {
          gravityForce: 0,
          loadForce: 0,
          coulomb: friction,
          viscous: damping,
          stopForce,
        };
      },
      gravityForce: () => 0,
    };
  },
};
