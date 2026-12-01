import type { Mechanism, MechanismDefinition, ParamSpec } from "./types";
import { clamp, gainUnits, metreDisplay } from "./display";

const params: ParamSpec[] = [
  {
    key: "wheelRadius",
    label: "Wheel radius",
    unit: "mm",
    min: 25,
    max: 150,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
  },
  {
    key: "effectiveMass",
    label: "Effective robot mass",
    unit: "kg",
    min: 5,
    max: 120,
    step: 1,
    scale: 1,
    decimals: 0,
    group: "physical",
    hint: "Total translating mass carried by the equivalent wheel.",
  },
  {
    key: "wheelInertia",
    label: "Wheel inertia",
    unit: "10⁻³ kg·m²",
    min: 1,
    max: 300,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Equivalent rotating inertia at the axle, both sides combined.",
  },
  {
    key: "rollingResistance",
    label: "Rolling resistance",
    unit: "N",
    min: 0,
    max: 120,
    step: 1,
    scale: 1,
    decimals: 0,
    group: "physical",
  },
  {
    key: "extraResistance",
    label: "External resistance",
    unit: "N",
    min: 0,
    max: 250,
    step: 1,
    scale: 1,
    decimals: 0,
    group: "physical",
    live: true,
    hint: "Increase while running to simulate carpet, a defender, or a dragged load.",
  },
  {
    key: "drag",
    label: "Speed-dependent drag",
    unit: "N·s/m",
    min: 0,
    max: 80,
    step: 0.5,
    scale: 1,
    decimals: 1,
    group: "physical",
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

export const drivetrain: MechanismDefinition = {
  id: "drivetrain",
  name: "Drivetrain",
  short: "Drivetrain",
  blurb:
    "An equivalent wheel and chassis. Translational inertia and rolling resistance set the load.",
  modes: ["velocity", "position"],
  params,
  defaults: {
    wheelRadius: 0.05,
    effectiveMass: 55,
    wheelInertia: 0.02,
    rollingResistance: 12,
    extraResistance: 0,
    drag: 8,
    gearRatio: 6,
    efficiency: 0.85,
  },
  initialPosition: 0,
  positionStep: 0.1,
  disturbance: { unit: "N", defaultMagnitude: 80, maxMagnitude: 400 },
  presets: {
    velocity: {
      target: 2.5,
      targetRange: { min: -4.5, max: 4.5, step: 0.1 },
      gains: { kp: 40, ki: 60, kd: 0.5, kf: 2.58 },
      gainRanges: {
        kp: { min: 0, max: 120, step: 0.5 },
        ki: { min: 0, max: 300, step: 1 },
        kd: { min: 0, max: 10, step: 0.05 },
        kf: { min: 0, max: 10, step: 0.05 },
      },
      gainUnits: gainUnits("linear", "velocity"),
    },
    position: {
      target: 3,
      targetRange: { min: -20, max: 20, step: 0.1 },
      gains: { kp: 700, ki: 300, kd: 20, kf: 2.58 },
      gainRanges: {
        kp: { min: 0, max: 3000, step: 10 },
        ki: { min: 0, max: 2000, step: 10 },
        kd: { min: 0, max: 200, step: 1 },
        kf: { min: 0, max: 10, step: 0.05 },
      },
      gainUnits: gainUnits("linear", "position"),
      profileRange: {
        maxVel: { min: 0.2, max: 5, step: 0.1 },
        maxAcc: { min: 0.2, max: 6, step: 0.1 },
      },
      profile: { maxVel: 2.5, maxAcc: 1.5 },
    },
  },
  create(p): Mechanism {
    const radius = Math.max(0.01, p.wheelRadius);
    const mass = Math.max(1, p.effectiveMass);
    const wheelInertia = Math.max(0.0001, p.wheelInertia);
    const inertia = mass + wheelInertia / (radius * radius);
    const rolling = Math.max(0, p.rollingResistance) + Math.max(0, p.extraResistance);
    const drag = Math.max(0, p.drag);
    const gearRatio = Math.max(1, p.gearRatio);
    const efficiency = clamp(p.efficiency, 0.3, 1);
    const display = metreDisplay();

    return {
      id: "drivetrain",
      kind: "linear",
      gearRatio,
      efficiency,
      inertia,
      reflectedRotorFactor: (gearRatio * gearRatio) / (radius * radius),
      forceFactor: 1 / radius,
      limits: { min: -25, max: 25 },
      initialPosition: 0,
      ...display,
      dynamics(_position, _rate) {
        return {
          gravityForce: 0,
          loadForce: 0,
          coulomb: rolling,
          viscous: drag,
          stopForce: 0,
        };
      },
      gravityForce: () => 0,
    };
  },
};
