import { describe, expect, it } from '@jest/globals'
import { agentAngle, dotRoute, linkPath, linkPoints, litTicks, nodePoint, ringPoint, ringTicks, stubPath, wedgePath } from '../../lib/agentRing'

const litOnes = (index: number, today: number, total: number) =>
    ringTicks(index, today, total).flatMap((tick, position) => (tick.lit ? [position] : []))

describe('agentRing', () => {
    it('measures angles clockwise from the top of the centre', () => {
        expect(ringPoint(100, 0)).toEqual({ x: 200, y: 120 })
        expect(ringPoint(100, 90)).toEqual({ x: 300, y: 220 })
    })

    it('gives each agent its own tenth, the first at the top', () => {
        expect([0, 1, 5, 9].map(agentAngle)).toEqual([0, 36, 180, 324])
    })

    it('spreads 20 ticks 1.5 degrees apart, leaving a gap between agents', () => {
        const angle = ({ x2, y2 }: { x2: number; y2: number }) => (Math.atan2(x2 - 200, 220 - y2) * 180) / Math.PI

        const ticks = ringTicks(0, 0, 0)

        expect(angle(ticks[0])).toBeCloseTo(-14.25, 0)
        expect(angle(ticks[19])).toBeCloseTo(14.25, 0)
    })

    it('lights nothing when there are no tokens at all', () => {
        expect(litOnes(0, 0, 0)).toEqual([])
    })

    it('lights all 20 ticks when one agent did all the work', () => {
        expect(litOnes(2, 249_000, 249_000)).toHaveLength(20)
    })

    it('centres a share inside the tenth', () => {
        // A tenth of the total is 2 ticks.
        expect(Array.from({ length: 10 }, (_, index) => litOnes(index, 100, 1000))).toEqual(Array(10).fill([9, 10]))
    })

    it('still lights 1 tick for a very small share', () => {
        expect(litTicks(1, 1_000_000)).toBe(1)
    })

    it('lights nothing for an idle agent while others worked', () => {
        expect(litTicks(0, 500)).toBe(0)
    })

    it('draws a lit tick longer than an unlit one', () => {
        const radius = (tick: { x1: number; y1: number }) => Math.round(Math.hypot(tick.x1 - 200, tick.y1 - 220))

        const ticks = ringTicks(0, 100, 800)

        expect(radius(ticks[0])).toBe(156)
        expect(radius(ticks[9])).toBe(146)
    })

    it('puts the circle of an agent 118 from the centre', () => {
        expect(nodePoint(0)).toEqual({ x: 200, y: 102 })
    })

    it('joins the first agent straight down from the card above the ring', () => {
        expect(linkPath(0)).toBe('M200 33V44')
        expect(linkPoints(0)).toEqual([{ x: 200, y: 33 }, { x: 200, y: 33 }, { x: 200, y: 44 }])
    })

    it.each([
        [1, 'M400 54.5H380L303.5 77.6'],
        [4, 'M400 417.5H380L303.5 362.4'],
        [6, 'M0 417.5H20L96.5 362.4'],
        [9, 'M0 54.5H20L96.5 77.6'],
    ])('joins agent %i to its card', (index, path) => {
        expect(linkPath(index)).toBe(path)
    })

    it('joins the agent at the bottom straight up from the card under the ring', () => {
        expect(linkPath(5)).toBe('M200 407V396')
    })

    it('gives the corners of a line from the card to the ring, for the dot that travels it', () => {
        expect(linkPoints(1)).toEqual([{ x: 400, y: 54.5 }, { x: 380, y: 54.5 }, ringPoint(176, 36)])
    })
})

describe('what the ring can be clicked on', () => {
    it('gives the first agent the 36 degree slice from radius 92 to 180', () => {
        const from = ringPoint(92, -18)
        const to = ringPoint(180, -18)

        expect(wedgePath(0)).toContain(`M${from.x} ${from.y}L${to.x} ${to.y}A180 180 0 0 1`)
    })

    it('runs the strip over the ticks from radius 180 to 142', () => {
        expect(stubPath(0)).toBe('M200 40L200 78')
    })
})

describe('dotRoute', () => {
    it('runs a received packet from the card, by the bend, to the circle', () => {
        const { points } = dotRoute(1, false, 'in')

        expect(points).toEqual([...linkPoints(1), ringPoint(144, 36)])
    })

    it('runs a sent packet the other way', () => {
        const { points } = dotRoute(1, false, 'out')

        expect(points).toEqual([ringPoint(144, 36), ...linkPoints(1).reverse()])
    })

    it('runs only over the ticks where there are no lines', () => {
        const { points, offsets, duration } = dotRoute(0, true, 'in')

        expect(points).toEqual([ringPoint(178, 0), ringPoint(144, 0)])
        expect(offsets).toEqual([0, 1])
        expect(duration).toBe(770)
    })

    it('takes 0.6 s and 5 ms for each unit, at most 1.6 s', () => {
        const { duration } = dotRoute(2, false, 'in')

        expect(duration).toBeGreaterThan(770)
        expect(duration).toBeLessThanOrEqual(1600)
    })
})
