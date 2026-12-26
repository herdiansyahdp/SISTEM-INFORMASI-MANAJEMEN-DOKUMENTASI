export function computeMaxConcurrentUsage(allocations, interval) {
  const points = [];
  for (const allocation of allocations) {
    let start = new Date(allocation.event.startTime).getTime();
    let end = new Date(allocation.event.endTime).getTime();
    if (interval) {
      start = Math.max(start, new Date(interval.startTime).getTime());
      end = Math.min(end, new Date(interval.endTime).getTime());
    }
    if (start >= end) continue;
    points.push({ time: start, delta: allocation.quantity });
    points.push({ time: end, delta: -allocation.quantity });
  }

  // Process endings (-delta) before starts (+delta) at the same timestamp so adjacent events do not stack.
  points.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let current = 0;
  let max = 0;
  for (const point of points) {
    current += point.delta;
    if (current > max) max = current;
  }
  return max;
}
