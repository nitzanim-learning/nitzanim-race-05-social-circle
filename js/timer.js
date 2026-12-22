export const GATE_MS = 60_000;
export const DURATIONS = Object.freeze({ architect: 240_000, circle: 180_000 });
// performance.now() is monotonic in the current document. The time origin makes
// it comparable across reloads; a checkpoint prevents negative elapsed time.
const now = () => performance.timeOrigin + performance.now();
export function startTimer() { return { startedAt: now(), elapsed: 0 }; }
export function elapsed(timer) {
  if (!timer || !Number.isFinite(timer.startedAt)) return 0;
  return Math.min(Math.max(0, Number(timer.elapsed) || 0, now() - timer.startedAt), 86_400_000);
}
export function checkpoint(timer) { return timer ? { ...timer, elapsed: elapsed(timer) } : null; }
export function clockText(ms) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
