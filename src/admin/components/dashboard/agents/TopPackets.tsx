import { useRef, type RefObject } from 'react'
import { topPackets, capital } from '../../../../lib/packetView'
import { formatTokens } from './format'
import { useHoldPlace } from './useHoldPlace'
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
    const section = useRef<HTMLDivElement>(null)

    useHoldPlace(section, bodyRef, top.map((entry) => `${entry.key} ${entry.tokens}`).join())

    return (
        <div ref={section} className="ai-top-box">
            {top.length > 0 && (
                <>
                    <h3>What took the most tokens</h3>
                    <p className="ai-top-note">
                        Estimates, for what {agent} received{isCut ? ', from the newest 150' : ''}
                    </p>
                    <ul className="ai-top">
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
            )}
        </div>
    )
}
