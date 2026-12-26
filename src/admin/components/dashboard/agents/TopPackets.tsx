import { useLayoutEffect, useRef, type RefObject } from 'react'
import { topPackets, capital } from '../../../../lib/packetView'
import { formatTokens } from './format'
import type { IAgentPacket } from '../../../../types'

interface ITopPacketsProps {
    /** The agent's first name. */
    agent: string
    packets: IAgentPacket[]
    isCut: boolean
    bodyRef: RefObject<HTMLDivElement | null>
}

export const TopPackets = ({ agent, packets, isCut, bodyRef }: ITopPacketsProps) => {
    const top = topPackets(packets)
    const list = useRef<HTMLUListElement>(null)
    const height = useRef(0)

    // It grows while someone reads further down: keep their line where it was.
    useLayoutEffect(() => {
        const element = list.current
        const body = bodyRef.current
        if (!element || !body) return
        const grown = element.offsetHeight - height.current
        const isAbove = element.getBoundingClientRect().bottom < body.getBoundingClientRect().top
        if (height.current && grown > 0 && isAbove) body.scrollTop += grown
        height.current = element.offsetHeight
    })

    if (!top.length) return null

    return (
        <>
            <h3>What took the most tokens</h3>
            <p className="ai-top-note">
                Estimates, for what {agent} received{isCut ? ', from the newest 150' : ''}
            </p>
            <ul ref={list} className="ai-top">
                {top.map((entry) => (
                    <li key={entry.key}>
                        <p>
                            <span title={entry.name}>{entry.main}</span> <span>about {formatTokens(entry.tokens)}</span>
                        </p>
                        <small>
                            {capital(entry.kind)}, {entry.times === 1 ? 'once' : `${entry.times} times`}
                        </small>
                        <div className="ai-bar" aria-hidden="true">
                            <i style={{ width: `${(100 * entry.tokens) / top[0].tokens}%` }} />
                        </div>
                    </li>
                ))}
            </ul>
        </>
    )
}
