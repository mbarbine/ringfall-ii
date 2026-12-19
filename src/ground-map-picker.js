// The minimap and Grab share real destination objects. An unavailable gate
// stays in the hit test so its marker cannot redirect a tap to another venue.
export function nextGroundWaypoint(route, waypoints) {
  return waypoints[(waypoints.indexOf(route) + 1) % waypoints.length];
}

export function pickGroundWaypoint(x, y, markers, mapX, mapY, isAvailable) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let nearest = null;
  let distance = Infinity;
  for (const point of markers) {
    const d = Math.hypot(x - mapX(point.x), y - mapY(point.z));
    if (d < distance) {
      distance = d;
      nearest = point;
    }
  }
  return nearest && distance <= (nearest.gate ? 10 : 18) && isAvailable(nearest) ? nearest : null;
}
