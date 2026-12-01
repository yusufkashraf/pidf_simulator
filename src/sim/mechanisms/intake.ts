import type { Mechanism, MechanismDefinition, ParamSpec } from "./types";
import { clamp, gainUnits, rpmDisplay } from "./display";

const params: ParamSpec[] = [
  {
    key: "rollerRadius",
    label: "Roller radius",
    unit: "mm",
    min: 10,
    max: 100,
    step: 0.5,
    scale: 1000,
    decimals: 1,
    group: "physical",
    hint: "Sets the surface speed and converts piece load force to torque.",
  },
  {
    key: "rollerInertia",
    label: "Roller inertia",
    unit: "10⁻³ kg·m²",
    min: 1,
    max: 100,
    step: 0.5,
    scale: 1000,
    decimals: 1,
    group: "physical",
    hint: "Includes the roller and its drive pulley, at the output shaft.",
  },
  {
    key: "frictionTorque",
    label: "Bearing friction",
    unit: "mN·m",
    min: 0,
    max: 500,
    step: 1,
    scale: 1000,
    decimals: 0,
    group: "physical",
  },
  {
    key: "gamePieceLoad",
    label: "Game piece load",
    unit: "N",
    min: 0,
    max: 60,
    step: 0.5,
    scale: 1,
    decimals: 1,
    group: "physical",
    live: true,
    hint: "Effective drag force from pieces in the intake, applied at the roller surface.",
  },
  {
    key: "gearRatio",
    label: "Gear ratio",
    unit: "×",
    min: 1,
    max: 15,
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

export const intake: MechanismDefinition = {
  id: "intake",
  name: "Intake roller",
  short: "Intake",
  blurb:
    "A high-speed roller feeding game pieces. Piece drag adds a Coulomb load at the roller surface.",
  modes: ["velocity"],
  params,
  defaults: {
    rollerRadius: 0.025,
    rollerInertia: 0.004,
    frictionTorque: 0.03,
    gamePieceLoad: 8,
    gearRatio: 4,
    efficiency: 0.8,
  },
  initialPosition: 0,
  positionStep: 0.1,
  disturbance: { unit: "N", defaultMagnitude: 6, maxMagnitude: 40 },
  presets: {
    velocity: {
      target: 400 * (Math.PI / 30),
      targetRange: { min: 0, max: 1200, step: 10 },
      gains: { kp: 0.2, ki: 1.2, kd: 0.005, kf: 0.086 },
      gainRanges: {
        kp: { min: 0, max: 1.5, step: 0.01 },
        ki: { min: 0, max: 8, step: 0.05 },
        kd: { min: 0, max: 0.05, step: 0.001 },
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
    const radius = Math.max(0.005, p.rollerRadius);
    const inertia = Math.max(0.0001, p.rollerInertia);
    const friction = Math.max(0, p.frictionTorque);
    const pieceLoad = Math.max(0, p.gamePieceLoad) * radius;
    const gearRatio = Math.max(1, p.gearRatio);
    const efficiency = clamp(p.efficiency, 0.3, 1);
    const display = rpmDisplay();

    return {
      id: "intake",
      kind: "rotational",
      gearRatio,
      efficiency,
      inertia,
      reflectedRotorFactor: gearRatio * gearRatio,
      forceFactor: 1,
      limits: null,
      initialPosition: 0,
      ...display,
      dynamics(_position, _rate) {
        return {
          gravityForce: 0,
          loadForce: 0,
          coulomb: friction + pieceLoad,
          viscous: 0,
          stopForce: 0,
        };
      },
      gravityForce: () => 0,
    };
  },
};
