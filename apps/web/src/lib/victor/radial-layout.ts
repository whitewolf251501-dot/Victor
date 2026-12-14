export interface RadialPoint {
  /** Horizontal centre of the node as a percentage of the orbit container. */
  x: number
  /** Vertical centre of the node as a percentage of the orbit container. */
  y: number
  angle: number
}

/**
 * Places `count` nodes evenly on a circle. Positions are percentages of the
 * container so the orbit scales with its box. The first node sits at
 * `startAngle` (degrees, 0 = three o'clock, -90 = twelve o'clock).
 */
export function radialPoints(count: number, radius: number, startAngle = -90): RadialPoint[] {
  if (count <= 0) return []
  const step = 360 / count
  return Array.from({ length: count }, (_, index) => {
    const angle = startAngle + index * step
    const radians = (angle * Math.PI) / 180
    return {
      x: round(50 + radius * Math.cos(radians)),
      y: round(50 + radius * Math.sin(radians)),
      angle: round(((angle % 360) + 360) % 360),
    }
  })
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
