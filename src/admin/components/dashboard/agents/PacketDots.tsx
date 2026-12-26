import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AGENTS } from '../../../../lib/agentMetrics'
import { dotRoute, nodePoint, restPoint } from '../../../../lib/agentRing'
import type { IPacketStore } from '../../../../lib/useAgentPackets'
import { PacketMark } from './PacketMark'
import { prefersReducedMotion } from './reducedMotion'

const AT_MOST = 15
const REST_MS = 1600
// Long enough to be seen before agents.css fades it out.
const GLOW_MS = 120
// Under this width of the section there are no lines.
const NARROW = 960

interface IDot {
    id: number
    index: number
    direction: 'in' | 'out'
    isNarrow: boolean
    isStill: boolean
}

const translate = ({ x, y }: { x: number; y: number }) => `translate(${x}px, ${y}px)`

const Dot = ({ index, direction, isNarrow, isStill }: IDot) => {
    const element = useRef<HTMLSpanElement>(null)
    const route = dotRoute(index, isNarrow, direction)

    useLayoutEffect(() => {
        if (isStill) return
        const { points, offsets, duration } = dotRoute(index, isNarrow, direction)
        const timing: KeyframeAnimationOptions = { duration, fill: 'both' }
        element.current?.animate?.(
            points.map((point, step) => ({ transform: translate(point), offset: offsets[step] })),
            timing,
        )
        element.current?.animate?.(
            [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }],
            timing,
        )
    }, [index, direction, isNarrow, isStill])

    return (
        <span
            ref={element}
            className="ai-packet"
            aria-hidden="true"
            style={{ transform: translate(isStill ? restPoint(index, isNarrow) : route.points[0]) }}
        >
            <PacketMark direction={direction} />
        </span>
    )
}

/**
 * One dot for each packet that arrives. It keeps its own state, so the ring is
 * not drawn again for them.
 */
export const PacketDots = ({ store }: { store: IPacketStore }) => {
    const [dots, setDots] = useState<IDot[]>([])
    const [glows, setGlows] = useState<number[]>(() => AGENTS.map(() => 0))
    const layer = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const timers = new Set<number>()
        let nextId = 0

        const later = (ms: number, run: () => void) => {
            const timer = window.setTimeout(() => {
                timers.delete(timer)
                run()
            }, ms)
            timers.add(timer)
        }

        const light = (index: number, ms: number) => {
            const add = (step: number) =>
                setGlows((counts) => counts.map((count, agent) => (agent === index ? count + step : count)))
            add(1)
            later(ms, () => add(-1))
        }

        const run = (index: number, direction: 'in' | 'out') => {
            if (document.hidden) return
            const isStill = prefersReducedMotion()
            const isNarrow = (layer.current?.closest('.ai-team')?.clientWidth ?? 0) < NARROW
            const id = (nextId += 1)
            const duration = isStill ? REST_MS : dotRoute(index, isNarrow, direction).duration
            setDots((shown) => [...shown, { id, index, direction, isNarrow, isStill }])
            // The circle lights when a packet leaves it, or when one lands.
            if (isStill) light(index, REST_MS)
            else if (direction === 'out') light(index, GLOW_MS)
            later(duration, () => {
                setDots((shown) => shown.filter((dot) => dot.id !== id))
                if (!isStill && direction === 'in') light(index, GLOW_MS)
            })
        }

        const stop = store.onArrive((data, packets) => {
            const index = AGENTS.findIndex((agent) => agent.key === data.agent)
            if (index < 0) return
            const newest = packets.slice(-AT_MOST)
            const gap = Math.min(600, 4500 / newest.length)
            newest.forEach((packet, step) => later(step * gap, () => run(index, packet.direction)))
        })

        return () => {
            stop()
            timers.forEach(window.clearTimeout)
        }
    }, [store])

    return (
        <div ref={layer}>
            {AGENTS.map(({ key }, index) => {
                const { x, y } = nodePoint(index)
                return (
                    <span
                        key={key}
                        className={`ai-glow${glows[index] > 0 ? ' on' : ''}`}
                        style={{ left: x, top: y }}
                        aria-hidden="true"
                    />
                )
            })}
            {dots.map((dot) => (
                <Dot key={dot.id} {...dot} />
            ))}
        </div>
    )
}
