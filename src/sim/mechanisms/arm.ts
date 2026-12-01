import type { Mechanism, MechanismDefinition, ParamSpec } from "./types";
import { DEG_TO_RAD, GRAVITY, clamp, degreeDisplay, gainUnits } from "./display";

const params: ParamSpec[] = [
  {
    key: "armLength",
    label: "Arm length",
    unit: "mm",
    min: 100,
    max: 1000,
    step: 5,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Pivot to payload attachment point.",
  },
  {
    key: "armMass",
    label: "Arm mass",
    unit: "kg",
    min: 0.2,
    max: 15,
    step: 0.05,
    scale: 1,
    decimals: 2,
    group: "physical",
  },
  {
    key: "comDistance",
    label: "Centre of mass",
    unit: "mm",
    min: 20,
    max: 1000,
    step: 5,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Distance from the pivot to the arm's centre of mass.",
  },
  {
    key: "payloadMass",
    label: "Payload mass",
    unit: "kg",
    min: 0,
    max: 15,
    step: 0.05,
    scale: 1,
    decimals: 2,
    group: "physical",
    live: true,
    hint: "Change while running to see the gravity torque change.",
  },
  {
    key: "frictionTorque",
    label: "Bearing friction",
    unit: "mN·m",
    min: 0,
    max: 2000,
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
    hint: "Angular hard stop at the lower limit.",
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
    max: 120,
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

export const arm: MechanismDefinition = {
  id: "arm",
  name: "Single-joint arm",
  short: "Arm",
  blurb:
    "A pivoting link carrying its own mass and a payload. Gravity torque peaks when horizontal.",
  modes: ["position"],
  params,
  defaults: {
    armLength: 0.45,
    armMass: 2.2,
    comDistance: 0.24,
    payloadMass: 1.2,
    frictionTorque: 0.15,
    damping: 0.05,
    minAngle: -30 * DEG_TO_RAD,
    maxAngle: 100 * DEG_TO_RAD,
    gearRatio: 40,
    efficiency: 0.8,
  },
  initialPosition: 0,
  positionStep: 1,
  disturbance: { unit: "N·m", defaultMagnitude: 3, maxMagnitude: 20 },
  presets: {
    position: {
      target: 55 * DEG_TO_RAD,
      targetRange: { min: -30, max: 100, step: 1 },
      gains: { kp: 60, ki: 30, kd: 1.0, kf: 0.86 },
      gainRanges: {
        kp: { min: 0, max: 200, step: 0.5 },
        ki: { min: 0, max: 120, step: 0.5 },
        kd: { min: 0, max: 6, step: 0.05 },
        kf: { min: 0, max: 3, step: 0.02 },
      },
      gainUnits: gainUnits("angular", "position"),
      profileRange: {
        maxVel: { min: 10, max: 400, step: 5 },
        maxAcc: { min: 50, max: 1500, step: 25 },
      },
      profile: { maxVel: 2.1, maxAcc: 7.9 },
    },
    velocity: {
      target: 90 * DEG_TO_RAD,
      targetRange: { min: -400, max: 400, step: 5 },
      gains: { kp: 1.2, ki: 4, kd: 0.02, kf: 0.86 },
      gainRanges: {
        kp: { min: 0, max: 10, step: 0.05 },
        ki: { min: 0, max: 40, step: 0.2 },
        kd: { min: 0, max: 0.5, step: 0.005 },
        kf: { min: 0, max: 3, step: 0.02 },
      },
      gainUnits: gainUnits("angular", "velocity"),
    },
  },
  create(p): Mechanism {
    const length = Math.max(0.05, p.armLength);
    const comDistance = clamp(p.comDistance, 0, length);
    const armMass = Math.max(0.05, p.armMass);
    const payload = Math.max(0, p.payloadMass);
    const inertia = armMass * (length * length / 12 + comDistance * comDistance) + payload * length * length;
    const gravityMoment = (armMass * comDistance + payload * length) * GRAVITY;
    const friction = Math.max(0, p.frictionTorque);
    const damping = Math.max(0, p.damping);
    const lower = Math.min(p.minAngle, p.maxAngle);
    const upper = Math.max(p.minAngle, p.maxAngle);
    const gearRatio = Math.max(1, p.gearRatio);
    const efficiency = clamp(p.efficiency, 0.3, 1);
    const stopK = 2500;
    const stopC = 2 * 0.8 * Math.sqrt(stopK * Math.max(inertia, 0.001));
    const display = degreeDisplay();

    return {
      id: "arm",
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
          gravityForce: -gravityMoment * Math.cos(position),
          loadForce: 0,
          coulomb: friction,
          viscous: damping,
          stopForce,
        };
      },
      gravityForce(position: number) {
        return -gravityMoment * Math.cos(position);
      },
    };
  },
};
