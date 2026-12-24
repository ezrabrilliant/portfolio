// Each trip goes from daylight through dusk to a night landing.
export const routes = [
  ['petak-umpet', 'gtid', 'orbit-store'],
  ['videos', 'oxmotion', 'glyph'],
  ['pos-monosuko', 'bee-furniture-crm', 'cinehub'],
  ['pawcare', 'pay2win', 'ezra-bot'],
  ['quizforge', 'report', 'presence'],
  ['rea', 'pedulipasal', 'world']
]

export const legSeconds = 9
export const ringsPerLeg = 4
export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value))

// Keep the centre of the aircraft and the ring hit area in the same units
// as the renderer, even when changing orientation in the middle of a trip.
export function airspace(width, height) {
  const radius = Math.min(width * .25, height * .155)
  return {
    // Leave room for the wingtips at full steering lock on narrow phones.
    x: Math.min(width * .35, height * .56, width * .49 - radius * .83),
    y: Math.min(height * .24, width * .37),
    radius
  }
}

export function newTrip(route) {
  const gates = []
  for (let i = 0; i < routes[route].length * ringsPerLeg; i++) {
    const side = route % 2 ? -1 : 1
    const phase = i * 1.36 + route * .7
    gates.push({
      x: i === 0 ? 0 : .84 * Math.sin(phase) * side,
      y: i === 0 ? 0 : .76 * Math.cos(phase * 1.5),
      time: Math.floor(i / ringsPerLeg) * legSeconds + 2.25 + i % ringsPerLeg * 1.9
    })
  }
  return {
    gates, time: 0, next: 0, leg: 0, streak: 0, score: 0,
    x: 0, y: 0, vx: 0, vy: 0, bank: 0, pitch: 0, done: false
  }
}

export function aligned(trip, gate, field) {
  return Math.hypot((gate.x - trip.x) * field.x, (gate.y - trip.y) * field.y) <= field.radius
}

// Advance to each crossing exactly once. Substeps keep steering consistent
// on slow devices, and the flight clock never counts time spent paused.
export function advance(trip, target, field, elapsed, cross) {
  const end = trip.gates.length / ringsPerLeg * legSeconds
  const until = Math.min(end, trip.time + elapsed)
  while (trip.time < until) {
    const gate = trip.gates[trip.next]
    const t = Math.min(until, trip.time + 1/120, gate?.time ?? end)
    const dt = t - trip.time
    const ease = 1 - Math.exp(-dt * 12)
    trip.vx += (clamp((target.x - trip.x) * 8, -2.5, 2.5) - trip.vx) * ease
    trip.vy += (clamp((target.y - trip.y) * 8, -3, 3) - trip.vy) * ease
    trip.x = clamp(trip.x + trip.vx * dt, -1, 1)
    trip.y = clamp(trip.y + trip.vy * dt, -1, 1)
    trip.bank += (trip.vx * .21 - trip.bank) * ease
    trip.pitch += (trip.vy * .08 - trip.pitch) * ease
    trip.time = t
    if (gate && t === gate.time) {
      gate.hit = aligned(trip, gate, field)
      trip.streak = gate.hit ? trip.streak + 1 : 0
      if (gate.hit) trip.score++
      trip.next++
      cross(gate)
    }
  }
  trip.done = trip.time >= end
  trip.leg = Math.min(Math.floor(trip.time / legSeconds), trip.gates.length / ringsPerLeg - 1)
}
