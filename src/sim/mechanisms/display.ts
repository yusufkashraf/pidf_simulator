import type { ControlMode, GainKey } from "./types";

export const GRAVITY = 9.81;
export const RAD_TO_DEG = 180 / Math.PI;
export const DEG_TO_RAD = Math.PI / 180;
export const RAD_S_TO_RPM = 60 / (2 * Math.PI);
export const RPM_TO_RAD_S = (2 * Math.PI) / 60;

/**
 * Gain units follow from the controller's SI error units.
 * e, in position mode: rad or m. e, in velocity mode: rad/s or m/s.
 */
export function gainUnits(
  kind: "angular" | "linear",
  mode: ControlMode,
): Record<GainKey, string> {
  const p = kind === "angular" ? "rad" : "m";
  const v = kind === "angular" ? "rad/s" : "m/s";
  if (mode === "position") {
    return {
      kp: `V/${p}`,
      ki: `V/(${p}·s)`,
      kd: `V·s/${p}`,
      kf: `V/(${v})`,
    };
  }
  return {
    kp: `V/(${v})`,
    ki: `V/${p}`,
    kd: `V·s²/${p}`,
    kf: `V/(${v})`,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Rotational display in degrees and deg/s. */
export function degreeDisplay() {
  return {
    positionUnit: "deg",
    velocityUnit: "deg/s",
    positionDecimals: 1,
    velocityDecimals: 1,
    toDisplayPosition: (v: number) => v * RAD_TO_DEG,
    toSiPosition: (v: number) => v * DEG_TO_RAD,
    toDisplayVelocity: (v: number) => v * RAD_TO_DEG,
    toSiVelocity: (v: number) => v * DEG_TO_RAD,
  };
}

/** Rotational display in radians (position) and RPM (speed). */
export function rpmDisplay() {
  return {
    positionUnit: "rad",
    velocityUnit: "RPM",
    positionDecimals: 2,
    velocityDecimals: 0,
    toDisplayPosition: (v: number) => v,
    toSiPosition: (v: number) => v,
    toDisplayVelocity: (v: number) => v * RAD_S_TO_RPM,
    toSiVelocity: (v: number) => v * RPM_TO_RAD_S,
  };
}

/** Linear display in millimetres. */
export function millimetreDisplay() {
  return {
    positionUnit: "mm",
    velocityUnit: "mm/s",
    positionDecimals: 1,
    velocityDecimals: 1,
    toDisplayPosition: (v: number) => v * 1000,
    toSiPosition: (v: number) => v / 1000,
    toDisplayVelocity: (v: number) => v * 1000,
    toSiVelocity: (v: number) => v / 1000,
  };
}

/** Linear display in metres. */
export function metreDisplay() {
  return {
    positionUnit: "m",
    velocityUnit: "m/s",
    positionDecimals: 2,
    velocityDecimals: 2,
    toDisplayPosition: (v: number) => v,
    toSiPosition: (v: number) => v,
    toDisplayVelocity: (v: number) => v,
    toSiVelocity: (v: number) => v,
  };
}
