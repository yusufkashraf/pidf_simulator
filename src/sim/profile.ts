export interface ProfileLimits {
  maxVel: number;
  maxAcc: number;
}

export interface ProfileSample {
  pos: number;
  vel: number;
}

/**
 * Time-optimal trapezoidal motion profile in output units.
 * Starts and ends at rest at the requested position.
 */
export class TrapezoidalProfile {
  readonly start: number;
  readonly target: number;
  readonly tStart: number;
  readonly duration: number;
  private readonly direction: number;
  private readonly distance: number;
  private readonly vPeak: number;
  private readonly tAcc: number;
  private readonly tCruise: number;
  private readonly amax: number;
  private readonly dAcc: number;

  constructor(start: number, target: number, limits: ProfileLimits, tStart = 0) {
    this.start = start;
    this.target = target;
    this.tStart = tStart;
    this.direction = Math.sign(target - start) || 1;
    this.distance = Math.abs(target - start);
    this.amax = Math.max(1e-5, limits.maxAcc);
    const vmax = Math.max(1e-5, limits.maxVel);

    if (this.distance < 1e-12) {
      this.vPeak = 0;
      this.tAcc = 0;
      this.tCruise = 0;
      this.dAcc = 0;
      this.duration = 0;
      return;
    }

    let tAcc = vmax / this.amax;
    let dAcc = 0.5 * this.amax * tAcc * tAcc;
    let vPeak = vmax;
    if (2 * dAcc > this.distance) {
      vPeak = Math.sqrt(this.distance * this.amax);
      tAcc = vPeak / this.amax;
      dAcc = 0.5 * this.amax * tAcc * tAcc;
    }
    this.vPeak = vPeak;
    this.tAcc = tAcc;
    this.dAcc = dAcc;
    this.tCruise = Math.max(0, (this.distance - 2 * dAcc) / Math.max(1e-9, vPeak));
    this.duration = 2 * tAcc + this.tCruise;
  }

  sample(time: number): ProfileSample {
    if (this.duration <= 0) {
      return { pos: this.target, vel: 0 };
    }
    const elapsed = Math.min(Math.max(time - this.tStart, 0), this.duration);
    const accelEnd = this.tAcc;
    const cruiseEnd = this.tAcc + this.tCruise;
    let travelled: number;
    let speed: number;

    if (elapsed < accelEnd) {
      travelled = 0.5 * this.amax * elapsed * elapsed;
      speed = this.amax * elapsed;
    } else if (elapsed < cruiseEnd) {
      travelled = this.dAcc + this.vPeak * (elapsed - accelEnd);
      speed = this.vPeak;
    } else {
      const remaining = this.duration - elapsed;
      travelled = this.distance - 0.5 * this.amax * remaining * remaining;
      speed = this.amax * remaining;
    }

    return {
      pos: this.start + this.direction * travelled,
      vel: this.direction * speed,
    };
  }

  get active(): boolean {
    return this.duration > 0;
  }
}
