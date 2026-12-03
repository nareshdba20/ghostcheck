export interface Span {
  startSec: number;
  endSec: number;
}

/**
 * Window positions over a recording, `windowSec` long every `hopSec`.
 * If the windows stop more than a second before the end, one more window is added that ends exactly at the end.
 * A recording shorter than one window gets a single window covering all of it.
 */
export function windowSpans(durationSec: number, windowSec: number, hopSec: number): Span[] {
  if (durationSec <= windowSec) return [{ startSec: 0, endSec: durationSec }];
  const spans: Span[] = [];
  for (let start = 0; start + windowSec <= durationSec + 1e-9; start += hopSec) {
    spans.push({ startSec: start, endSec: start + windowSec });
  }
  const lastEnd = spans[spans.length - 1].endSec;
  if (durationSec - lastEnd > 1) spans.push({ startSec: durationSec - windowSec, endSec: durationSec });
  return spans;
}
