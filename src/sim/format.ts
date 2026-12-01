export function clampNumber(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Fixed-decimal formatting that never prints "-0.00". */
export function fmt(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "—";
  const threshold = 0.5 * Math.pow(10, -decimals);
  const normalized = Math.abs(value) < threshold ? 0 : value;
  return normalized.toFixed(decimals);
}

function trimZeros(text: string): string {
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/** Adaptive precision for gain values, which span several orders of magnitude. */
export function fmtGain(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs === 0) return "0";
  if (abs >= 1000) return trimZeros(value.toFixed(0));
  if (abs >= 100) return trimZeros(value.toFixed(1));
  if (abs >= 1) return trimZeros(value.toFixed(2));
  if (abs >= 0.01) return trimZeros(value.toFixed(4));
  if (abs >= 0.0001) return trimZeros(value.toFixed(5));
  return value.toExponential(2);
}

export function fmtSigned(value: number, decimals = 2): string {
  const text = fmt(value, decimals);
  return value > 0 ? `+${text}` : text;
}

export function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00.0";
  const minutes = Math.floor(seconds / 60);
  const secs = seconds - minutes * 60;
  return `${minutes}:${secs.toFixed(1).padStart(4, "0")}`;
}
