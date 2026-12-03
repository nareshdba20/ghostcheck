/** 83.4 -> "1:23". Used in plain-language reasons. */
export function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const round = (x: number, digits = 3) => Math.round(x * 10 ** digits) / 10 ** digits;

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}
