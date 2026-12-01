export interface MetricSeries {
  t: number[];
  actual: number[];
  velocity: number[];
  voltage: number[];
  current: number[];
}

export interface Metrics {
  riseTime: number | null;
  overshootPct: number | null;
  settlingTime: number | null;
  steadyStateError: number | null;
  peakVelocity: number | null;
  peakCurrent: number | null;
  rmsCurrent: number | null;
  maxVoltage: number | null;
  settled: boolean;
  band: number;
  elapsed: number;
}

export function emptyMetrics(): Metrics {
  return {
    riseTime: null,
    overshootPct: null,
    settlingTime: null,
    steadyStateError: null,
    peakVelocity: null,
    peakCurrent: null,
    rmsCurrent: null,
    maxVoltage: null,
    settled: false,
    band: 0,
    elapsed: 0,
  };
}

export function lowerBound(times: number[], value: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Metrics are derived entirely from logged simulation samples.
 *
 * Rise time  — 10 % → 90 % of the commanded step.
 * Overshoot  — furthest excursion past the command, as a % of the step.
 * Settling   — last exit from a ±2 % band, once the response is quiet for 0.2 s.
 * SS error   — mean error over the last 0.5 s.
 * The peak values are absolute maxima over the episode.
 */
export function computeMetrics(
  series: MetricSeries,
  fromTime: number,
  startValue: number,
  targetValue: number,
): Metrics {
  const n = series.t.length;
  const i0 = lowerBound(series.t, fromTime);
  if (i0 >= n || n === 0) return emptyMetrics();

  const delta = targetValue - startValue;
  const mag = Math.abs(delta);
  const direction = delta >= 0 ? 1 : -1;
  const band = Math.max(mag * 0.02, 1e-9);

  let peak = startValue;
  let t10: number | null = null;
  let t90: number | null = null;
  let lastOutside = -1;
  let peakVelocity = 0;
  let peakCurrent = 0;
  let sumSquares = 0;
  let maxVoltage = 0;
  let count = 0;

  for (let i = i0; i < n; i++) {
    const actual = series.actual[i];
    const time = series.t[i];
    if (direction > 0 ? actual > peak : actual < peak) peak = actual;

    if (mag > 1e-9) {
      if (t10 === null && (actual - (startValue + 0.1 * delta)) * direction >= 0) {
        t10 = time;
      }
      if (t90 === null && (actual - (startValue + 0.9 * delta)) * direction >= 0) {
        t90 = time;
      }
    }

    if (Math.abs(actual - targetValue) > band) lastOutside = i;
    peakVelocity = Math.max(peakVelocity, Math.abs(series.velocity[i]));
    peakCurrent = Math.max(peakCurrent, Math.abs(series.current[i]));
    sumSquares += series.current[i] * series.current[i];
    maxVoltage = Math.max(maxVoltage, Math.abs(series.voltage[i]));
    count++;
  }

  const lastIndex = n - 1;
  const endTime = series.t[lastIndex];
  const inBandAtEnd = Math.abs(series.actual[lastIndex] - targetValue) <= band;
  let quiet = true;
  const quietFrom = endTime - 0.2;
  for (let i = lastIndex; i >= i0 && series.t[i] >= quietFrom; i--) {
    if (Math.abs(series.actual[i] - targetValue) > band) {
      quiet = false;
      break;
    }
  }
  const settled = mag > 1e-9 && inBandAtEnd && quiet;

  let steadySum = 0;
  let steadyCount = 0;
  for (let i = n - 1; i >= i0 && series.t[i] >= endTime - 0.5; i--) {
    steadySum += targetValue - series.actual[i];
    steadyCount++;
  }

  return {
    riseTime: t10 !== null && t90 !== null && t90 >= t10 ? t90 - t10 : null,
    overshootPct:
      mag > 1e-9 ? Math.max(0, ((peak - targetValue) * direction * 100) / mag) : null,
    settlingTime: settled
      ? Math.max(0, (lastOutside > i0 ? series.t[lastOutside] : fromTime) - fromTime)
      : null,
    steadyStateError: steadyCount > 0 ? steadySum / steadyCount : null,
    peakVelocity: count > 0 ? peakVelocity : null,
    peakCurrent: count > 0 ? peakCurrent : null,
    rmsCurrent: count > 0 ? Math.sqrt(sumSquares / count) : null,
    maxVoltage: count > 0 ? maxVoltage : null,
    settled,
    band,
    elapsed: Math.max(0, endTime - fromTime),
  };
}
