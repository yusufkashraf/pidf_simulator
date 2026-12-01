import type { Mechanism, MechanismDefinition, MechanismId } from "./types";
import { flywheel } from "./flywheel";
import { slide } from "./slide";
import { arm } from "./arm";
import { turret } from "./turret";
import { intake } from "./intake";
import { drivetrain } from "./drivetrain";

export const MECHANISMS: MechanismDefinition[] = [
  flywheel,
  slide,
  arm,
  turret,
  intake,
  drivetrain,
];

const BY_ID = new Map(MECHANISMS.map((m) => [m.id, m]));

export function getDefinition(id: MechanismId): MechanismDefinition {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown mechanism: ${id}`);
  return def;
}

export function createMechanism(
  id: MechanismId,
  params: Record<string, number>,
): Mechanism {
  return getDefinition(id).create(params);
}

export function defaultParams(id: MechanismId): Record<string, number> {
  return { ...getDefinition(id).defaults };
}

export * from "./types";
