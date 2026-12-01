import type {
  Mechanism,
  MechanismDefinition,
  ParamSpec,
  SelectSpec,
} from "./types";
import { GRAVITY, clamp, gainUnits, millimetreDisplay } from "./display";

const params: ParamSpec[] = [
  {
    key: "carriageMass",
    label: "Moving mass",
    unit: "kg",
    min: 0.5,
    max: 30,
    step: 0.1,
    scale: 1,
    decimals: 2,
    group: "physical",
    hint: "Carriage and stage mass, excluding the added load.",
  },
  {
    key: "addedMass",
    label: "Added load mass",
    unit: "kg",
    min: 0,
    max: 30,
    step: 0.1,
    scale: 1,
    decimals: 2,
    group: "physical",
    live: true,
    hint: "Change this while running to add weight as a disturbance.",
  },
  {
    key: "spoolRadius",
    label: "Spool radius",
    unit: "mm",
    min: 8,
    max: 60,
    step: 0.5,
    scale: 1000,
    decimals: 1,
    group: "physical",
    hint: "Belt or cable radius: x = r·θ, F = τ/r.",
  },
  {
    key: "travel",
    label: "Travel",
    unit: "mm",
    min: 100,
    max: 1500,
    step: 10,
    scale: 1000,
    decimals: 0,
    group: "physical",
    hint: "Physical hard stops at 0 and full travel.",
  },
  {
    key: "frictionForce",
    label: "Guide friction",
    unit: "N",
    min: 0,
    max: 50,
    step: 0.1,
    scale: 1,
    decimals: 1,
    group: "physical",
    hint: "Coulomb friction force in the guide rails.",
  },
  {
    key: "damping",
    label: "Viscous damping",
    unit: "N·s/m",
    min: 0,
    max: 30,
    step: 0.1,
    scale: 1,
    decimals: 1,
    group: "physical",
  },
  {
    key: "gearRatio",
    label: "Gear ratio",
    unit: "×",
    min: 1,
    max: 25,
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

const select: SelectSpec = {
  key: "orientation",
  label: "Orientation",
  options: [
    { value: 1, label: "Vertical", hint: "Gravity acts along the travel axis." },
    { value: 0, label: "Horizontal", hint: "Gravity is carried by the guide." },
  ],
};

export const slide: MechanismDefinition = {
  id: "slide",
  name: "Linear slide",
  short: "Slide",
  blurb:
    "A carriage on a belt-driven rail. A vertical axis must carry its own weight.",
  modes: ["position", "velocity"],
  params,
  select,
  defaults: {
    carriageMass: 4,
    addedMass: 0,
    spoolRadius: 0.02,
    travel: 0.6,
    frictionForce: 1.2,
    damping: 0.8,
    gearRatio: 4,
    efficiency: 0.85,
    orientation: 1,
  },
  initialPosition: 0.04,
  positionStep: 5,
  disturbance: { unit: "N", defaultMagnitude: 20, maxMagnitude: 100 },
  presets: {
    position: {
      target: 0.35,
      targetRange: { min: 0, max: 600, step: 5 },
      gains: { kp: 400, ki: 200, kd: 5, kf: 4.3 },
      gainRanges: {
        kp: { min: 0, max: 3000, step: 10 },
        ki: { min: 0, max: 2000, step: 10 },
        kd: { min: 0, max: 60, step: 0.5 },
        kf: { min: 0, max: 20, step: 0.05 },
      },
      gainUnits: gainUnits("linear", "position"),
      profileRange: {
        maxVel: { min: 10, max: 1000, step: 10 },
        maxAcc: { min: 50, max: 5000, step: 50 },
      },
      profile: { maxVel: 0.4, maxAcc: 1.5 },
    },
    velocity: {
      target: 0.12,
      targetRange: { min: -1000, max: 1000, step: 10 },
      gains: { kp: 12, ki: 60, kd: 0.2, kf: 4.3 },
      gainRanges: {
        kp: { min: 0, max: 80, step: 0.5 },
        ki: { min: 0, max: 300, step: 1 },
        kd: { min: 0, max: 3, step: 0.01 },
        kf: { min: 0, max: 20, step: 0.05 },
      },
      gainUnits: gainUnits("linear", "velocity"),
    },
  },
  create(p): Mechanism {
    const spoolRadius = Math.max(0.004, p.spoolRadius);
    const travel = Math.max(0.05, p.travel);
    const carriageMass = Math.max(0.1, p.carriageMass);
    const mass = carriageMass + Math.max(0, p.addedMass);
    const vertical = p.orientation > 0.5;
    const inertia = mass;
    const guideFriction = Math.max(0, p.frictionForce);
    const damping = Math.max(0, p.damping);
    const gearRatio = Math.max(1, p.gearRatio);
    const efficiency = clamp(p.efficiency, 0.3, 1);
    // A padded hard stop: firm, but compliant enough to absorb an impact.
    const stopK = 30_000;
    const stopC = 2 * 0.9 * Math.sqrt(stopK * mass);
    const display = millimetreDisplay();
    const initialPosition = Math.min(0.05, travel * 0.2);

    return {
      id: "slide",
      kind: "linear",
      gearRatio,
      efficiency,
      inertia,
      reflectedRotorFactor: (gearRatio * gearRatio) / (spoolRadius * spoolRadius),
      forceFactor: 1 / spoolRadius,
      limits: { min: 0, max: travel },
      initialPosition,
      ...display,
      dynamics(position, rate) {
        let stopForce = 0;
        if (position > travel) {
          stopForce = -(stopK * (position - travel) + stopC * rate);
        } else if (position < 0) {
          stopForce = stopK * -position - stopC * rate;
        }
        return {
          gravityForce: vertical ? -mass * GRAVITY : 0,
          loadForce: 0,
          coulomb: guideFriction,
          viscous: damping,
          stopForce,
        };
      },
      gravityForce: () => (vertical ? -mass * GRAVITY : 0),
    };
  },
};
