import type { MotorConfig } from "./mechanisms/types";

export interface MotorOutput {
  /** Terminal current, positive when voltage drives forward (A). */
  current: number;
  /** Torque delivered at the output shaft after gearing and efficiency (N·m). */
  torque: number;
  backEmf: number;
}

/**
 * Instantaneous brushed-DC motor model, referred to the output shaft.
 *
 *   V = R·i + Ke·ω_motor
 *   τ_motor = Kt·i
 *   ω_motor = gearRatio · ω_output
 *
 * Gearbox efficiency is applied in the direction of power flow. When the load
 * backdrives the motor (torque and speed have opposite signs), the gearbox
 * multiplies the reflected torque by 1/η instead.
 */
export function motorOutput(
  voltage: number,
  outputSpeed: number,
  motor: MotorConfig,
  gearRatio: number,
  efficiency: number,
): MotorOutput {
  const motorSpeed = outputSpeed * gearRatio;
  const backEmf = motor.ke * motorSpeed;
  const current = (voltage - backEmf) / Math.max(1e-4, motor.resistance);
  const motorTorque = motor.kt * current;
  const driving = motorTorque * motorSpeed >= 0;
  const eta = driving ? efficiency : 1 / efficiency;
  return {
    current,
    torque: eta * gearRatio * motorTorque,
    backEmf,
  };
}

/** Voltage needed to hold a given output torque at zero speed. */
export function voltageForTorque(
  torque: number,
  motor: MotorConfig,
  gearRatio: number,
  efficiency: number,
): number {
  return (
    (motor.resistance * torque) /
    (Math.max(1e-6, motor.kt) * Math.max(0.05, efficiency) * Math.max(1, gearRatio))
  );
}
