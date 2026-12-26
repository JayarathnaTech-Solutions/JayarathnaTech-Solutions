import { useRef, useState, type KeyboardEvent } from 'react'
import { AGENTS } from '../../../../lib/agentMetrics'
import { linkPath, stubPath, wedgePath } from '../../../../lib/agentRing'
import type { IRingTargetsProps } from './props'

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** What can be pressed on the ring: an agent's slice, and the line to their card. */
export const RingTargets = ({ onOpen, onPoint, onPickLine, onOpenLine }: IRingTargetsProps) => {
    const lines = useRef<(SVGGElement | null)[]>([])
    // All the lines are one Tab stop: this is the one Tab reaches.
    const [stop, setStop] = useState(0)

    const onKeyDown = (event: KeyboardEvent, index: number) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpenLine(index, true)
            return
        }
        const count = AGENTS.length
        const targets: Record<string, number> = { Home: 0, End: count - 1 }
        if (event.key in STEPS) targets[event.key] = (index + STEPS[event.key] + count) % count
        if (!(event.key in targets)) return
        event.preventDefault()
        setStop(targets[event.key])
        lines.current[targets[event.key]]?.focus()
    }

    const point = (index: number | null) => {
        onPoint(index)
        onPickLine(index === null ? null : { index, byKey: false })
    }

    return (
        <svg className="ai-hits" width="400" height="472">
            {/* The cards open the same, so the slices are for the pointer only. */}
            <g aria-hidden="true">
                {AGENTS.map(({ key }, index) => (
                    <path
                        key={key}
                        className="ai-hit"
                        data-slice={key}
                        d={wedgePath(index)}
                        onClick={() => onOpen(index)}
                        onPointerEnter={() => onPoint(index)}
                        onPointerLeave={() => onPoint(null)}
                    />
                ))}
            </g>
            <g role="group" aria-label="Data by agent, arrow keys move round the ring">
                {AGENTS.map(({ key, name }, index) => (
                    <g
                        key={key}
                        ref={(element) => {
                            lines.current[index] = element
                        }}
                        className="ai-hit-line"
                        role="button"
                        tabIndex={index === stop ? 0 : -1}
                        aria-haspopup="dialog"
                        aria-label={`Data ${name} received and sent`}
                        // A click must not focus the line: the card takes focus.
                        onPointerDown={(event) => event.preventDefault()}
                        onPointerEnter={(event) => event.pointerType === 'mouse' && point(index)}
                        onPointerLeave={() => point(null)}
                        onFocus={() => {
                            setStop(index)
                            onPickLine({ index, byKey: true })
                        }}
                        onBlur={() => onPickLine(null)}
                        onClick={() => onOpenLine(index, false)}
                        onKeyDown={(event) => onKeyDown(event, index)}
                    >
                        <path className="wide" d={linkPath(index)} />
                        <path d={stubPath(index)} />
                    </g>
                ))}
            </g>
        </svg>
    )
}
