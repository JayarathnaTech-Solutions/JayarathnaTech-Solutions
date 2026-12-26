import { AGENTS } from '../../../../lib/agentMetrics'
import { tickLine } from '../../../../lib/agentRing'

const ticks = AGENTS.map((_, index) =>
    Array.from({ length: 20 }, (_, tick) => {
        const { x1, y1, x2, y2 } = tickLine(index, tick, false)
        return `M${x1} ${y1}L${x2} ${y2}`
    }).join(''),
).join('')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="472"><path d="${ticks}" stroke="#000" stroke-width="2.25"/></svg>`

/** The shape of the ticks, so the light sweeping round only shows on them. */
export const tickMask = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
