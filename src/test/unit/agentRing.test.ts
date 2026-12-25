import { describe, expect, it } from '@jest/globals'
import { agentAngle, linkPath, linkPoints, litTicks, nodePoint, ringPoint, ringTicks } from '../../lib/agentRing'

const litOnes = (index: number, today: number, total: number) =>
    ringTicks(index, today, total).flatMap((tick, position) => (tick.lit ? [position] : []))

describe('agentRing', () => {
    it('measures angles clockwise from the top of the centre', () => {
        expect(ringPoint(100, 0)).toEqual({ x: 200, y: 96 })
        expect(ringPoint(100, 90)).toEqual({ x: 300, y: 196 })
    })

    it('gives each agent its own eighth', () => {
        expect([0, 1, 7].map(agentAngle)).toEqual([22.5, 67.5, 337.5])
    })

    it('lights nothing when there are no tokens at all', () => {
        expect(litOnes(0, 0, 0)).toEqual([])
    })

    it('lights all 20 ticks when one agent did all the work', () => {
        expect(litOnes(2, 249_000, 249_000)).toHaveLength(20)
    })

    it('centres a share inside the eighth', () => {
        // An eighth of the total is 2.5 ticks, rounded to 3.
        expect(Array.from({ length: 8 }, (_, index) => litOnes(index, 100, 800))).toEqual(Array(8).fill([8, 9, 10]))
    })

    it('still lights 1 tick for a very small share', () => {
        expect(litTicks(1, 1_000_000)).toBe(1)
    })

    it('lights nothing for an idle agent while others worked', () => {
        expect(litTicks(0, 500)).toBe(0)
    })

    it('draws a lit tick longer than an unlit one', () => {
        const radius = (tick: { x1: number; y1: number }) => Math.round(Math.hypot(tick.x1 - 200, tick.y1 - 196))

        const ticks = ringTicks(0, 100, 800)

        expect(radius(ticks[0])).toBe(156)
        expect(radius(ticks[9])).toBe(146)
    })

    it('puts the circle of an agent 118 from the centre', () => {
        expect(nodePoint(0)).toEqual(ringPoint(118, 22.5))
    })

    it('joins the first agent to the top card on the right', () => {
        const end = ringPoint(176, 22.5)

        expect(linkPath(0)).toBe(`M400 54.5H380L${end.x} ${end.y}`)
    })

    it('joins the fifth agent to the bottom card on the left', () => {
        const end = ringPoint(176, 202.5)

        expect(linkPath(4)).toBe(`M0 417.5H20L${end.x} ${end.y}`)
    })

    it('gives the corners of a line from the card to the ring, for the dot that travels it', () => {
        expect(linkPoints(0)).toEqual([{ x: 400, y: 54.5 }, { x: 380, y: 54.5 }, ringPoint(176, 22.5)])
    })
})
