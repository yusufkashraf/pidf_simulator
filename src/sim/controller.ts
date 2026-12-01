import type { GainSet, TermToggles } from "./mechanisms/types";

export interface PIDFUpdate {
  dt: number;
  error: number;
  measurement: number;
  setpointVelocity: number;
  gains: GainSet;
  enabled: TermToggles;
  /** Symmetric voltage limit (V). */
  vmax: number;
  /** Optional gravity-compensation voltage, separate from F. */
  gravityVoltage: number;
}

export interface PIDFResult {
  voltage: number;
  unsaturated: number;
  saturated: boolean;
  terms: {
    p: number;
    i: number;
    d: number;
    f: number;
    g: number;
  };
  integral: number;
}

const DERIVATIVE_FILTER_TAU = 0.012; // s

/**
 * Discrete PIDF controller.
 *
 *   u = Kp·e + Ki·∫e dt + Kd·(de/dt) + Kf·r_v + u_gravity
 *
 * Derivative is taken on the measurement (u_D = -Kd·dy/dt) so a setpoint step
 * cannot produce derivative kick. The measurement derivative is low-pass
 * filtered. Integration is frozen while the output is saturated and the error
 * would push further into the rail, and the integral term is clamped to the
 * voltage limit. Disabled terms contribute exactly zero.
 */
export class PIDFController {
  private integral = 0;
  private previousMeasurement: number | null = null;
  private filteredDerivative = 0;

  reset(measurement: number): void {
    this.integral = 0;
    this.previousMeasurement = measurement;
    this.filteredDerivative = 0;
  }

  update(update: PIDFUpdate): PIDFResult {
    const { dt, error, measurement, setpointVelocity, gains, enabled, vmax, gravityVoltage } =
      update;
    const safeDt = Math.max(1e-6, dt);

    if (this.previousMeasurement === null) {
      this.previousMeasurement = measurement;
    }
    const rawDerivative = (measurement - this.previousMeasurement) / safeDt;
    this.previousMeasurement = measurement;
    const alpha = safeDt / (DERIVATIVE_FILTER_TAU + safeDt);
    this.filteredDerivative += (rawDerivative - this.filteredDerivative) * alpha;

    const pTerm = enabled.p ? gains.kp * error : 0;
    const dTerm = enabled.d ? -gains.kd * this.filteredDerivative : 0;
    const fTerm = enabled.f ? gains.kf * setpointVelocity : 0;
    const gTerm = gravityVoltage;

    if (!enabled.i) {
      this.integral = 0;
    }

    const integralLimit = gains.ki > 1e-12 ? vmax / gains.ki : 0;
    let iTerm = enabled.i ? gains.ki * this.integral : 0;

    if (enabled.i) {
      const tentativeIntegral = this.integral + error * safeDt;
      const clampedTentative = Math.max(
        -integralLimit,
        Math.min(integralLimit, tentativeIntegral),
      );
      const tentativeOutput =
        pTerm + gains.ki * clampedTentative + dTerm + fTerm + gTerm;
      const drivingFurtherIntoRail =
        (tentativeOutput >= vmax && error > 0) ||
        (tentativeOutput <= -vmax && error < 0);
      if (!drivingFurtherIntoRail) {
        this.integral = clampedTentative;
      }
      iTerm = gains.ki * this.integral;
    }

    const unsaturated = pTerm + iTerm + dTerm + fTerm + gTerm;
    const voltage = Math.max(-vmax, Math.min(vmax, unsaturated));

    return {
      voltage,
      unsaturated,
      saturated: Math.abs(unsaturated) > vmax + 1e-9,
      terms: { p: pTerm, i: iTerm, d: dTerm, f: fTerm, g: gTerm },
      integral: this.integral,
    };
  }
}
