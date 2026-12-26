import { capital, type ITopPacket } from '../../../../lib/packetView'
import { formatTokens } from './format'

interface ITopPacketsProps {
    /** The agent's first name. */
    agent: string
    top: ITopPacket[]
    isCut: boolean
}

export const TopPackets = ({ agent, top, isCut }: ITopPacketsProps) => {
    return (
        <div className="ai-top-box">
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
