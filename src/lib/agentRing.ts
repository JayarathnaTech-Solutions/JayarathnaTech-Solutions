// Geometry of the AI team ring, in the units of its 400px wide drawing. Each
// agent owns an equal share; angles are degrees clockwise from the top.
import { AGENTS } from './agentMetrics'

interface IRingPoint {
    x: number
    y: number
}

interface IRingTick {
    x1: number
    y1: number
    x2: number
    y2: number
    lit: boolean
}

const CENTRE = { x: 200, y: 220 }
const TICKS = 20
const SHARE = 360 / AGENTS.length
// Degrees between ticks: less than the 2 they would fill, so the groups stay apart.
const TICK_STEP = 1.5
// The first agent's card is above the ring and this one's below; those between are on the right.
const BOTTOM = AGENTS.length / 2

const tenth = (value: number) => Math.round(value * 10) / 10

export const ringPoint = (radius: number, degrees: number): IRingPoint => {
    const radians = (degrees * Math.PI) / 180
    return { x: tenth(CENTRE.x + radius * Math.sin(radians)), y: tenth(CENTRE.y - radius * Math.cos(radians)) }
}

export const agentAngle = (index: number) => SHARE * index

/** How many ticks show this share of today's tokens; any work at all shows one. */
export const litTicks = (today: number, total: number) =>
    today > 0 ? Math.max(1, Math.round((TICKS * today) / total)) : 0

/** One tick from the rim inwards; a lit one reaches further in. */
export const tickLine = (index: number, tick: number, lit: boolean) => {
    const degrees = agentAngle(index) + (tick - 9.5) * TICK_STEP
    const inner = ringPoint(lit ? 146 : 156, degrees)
    const outer = ringPoint(168, degrees)
    return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y }
}

export const ringTicks = (index: number, today: number, total: number): IRingTick[] => {
    const lit = litTicks(today, total)
    const first = Math.floor((TICKS - lit) / 2)

    return Array.from({ length: TICKS }, (_, tick) => {
        const isLit = tick >= first && tick < first + lit
        return { ...tickLine(index, tick, isLit), lit: isLit }
    })
}

export const nodePoint = (index: number) => ringPoint(118, agentAngle(index))

/**
 * Where the line to an agent's card starts, bends and ends: the first card is
 * above, then they go down the right column, below, and up the left.
 */
export const linkPoints = (index: number): [IRingPoint, IRingPoint, IRingPoint] => {
    const end = ringPoint(176, agentAngle(index))
    if (index === 0 || index === BOTTOM) {
        const card = { x: CENTRE.x, y: index === 0 ? 33 : 407 }
        return [card, card, end]
    }
    const right = index < BOTTOM
    const row = right ? index - 1 : AGENTS.length - 1 - index
    const y = 54.5 + 121 * row
    return [{ x: right ? 400 : 0, y }, { x: right ? 380 : 20, y }, end]
}

export const linkPath = (index: number) => {
    const [card, bend, ring] = linkPoints(index)
    if (card.x === ring.x) return `M${card.x} ${card.y}V${ring.y}`
    return `M${card.x} ${card.y}H${bend.x}L${ring.x} ${ring.y}`
}

const at = ({ x, y }: IRingPoint) => `${x} ${y}`

/** An agent's whole slice of the ring, for the pointer. */
export const wedgePath = (index: number) => {
    const from = agentAngle(index) - SHARE / 2
    const to = from + SHARE
    return (
        `M${at(ringPoint(92, from))}L${at(ringPoint(180, from))}A180 180 0 0 1 ${at(ringPoint(180, to))}` +
        `L${at(ringPoint(92, to))}A92 92 0 0 0 ${at(ringPoint(92, from))}Z`
    )
}

/** Across the ticks, where a line comes in: all there is of it on a narrow screen. */
export const stubPath = (index: number) =>
    `M${at(ringPoint(180, agentAngle(index)))}L${at(ringPoint(142, agentAngle(index)))}`

/**
 * The way one packet's dot goes: received towards the agent's circle, sent away
 * from it. Without lines (`isNarrow`) it only crosses the ticks.
 */
export const dotRoute = (index: number, isNarrow: boolean, direction: 'in' | 'out') => {
    const degrees = agentAngle(index)
    const way = isNarrow
        ? [ringPoint(178, degrees), ringPoint(144, degrees)]
        : [...linkPoints(index), ringPoint(144, degrees)]
    // A top or bottom card's bend is the card itself, so it has no length of its own.
    const points = direction === 'in' ? way : [...way].reverse()
    const distances = [0]
    points.slice(1).forEach((point, step) => {
        distances.push(distances[step] + Math.hypot(point.x - points[step].x, point.y - points[step].y))
    })
    const length = distances[distances.length - 1]

    return {
        points,
        offsets: distances.map((distance) => distance / length),
        duration: Math.round(Math.min(1600, 600 + 5 * length)),
    }
}

/** Where the mark stands instead of travelling, with reduced motion. */
export const restPoint = (index: number, isNarrow: boolean) => ringPoint(isNarrow ? 178 : 184, agentAngle(index))
