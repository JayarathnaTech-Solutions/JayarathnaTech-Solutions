import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { AGENTS } from '../../../../lib/agentMetrics'
import { firstName } from './agentName'
import { formatTokens, formatWorking } from './format'
import type { ITodayViewProps } from './props'

export const TodayView = ({ team, onOpen }: ITodayViewProps) => {
    const byTokens = [...team.agents].sort((a, b) => b.tokensToday - a.tokensToday).map(({ agent }) => agent)
    const [order, setOrder] = useState(byTokens)
    const [isPointed, setIsPointed] = useState(false)
    const [isFocused, setIsFocused] = useState(false)

    // Rows must not change places under the pointer or the keyboard.
    if (!isPointed && !isFocused && order.join() !== byTokens.join()) setOrder(byTokens)

    const most = Math.max(...team.agents.map(({ tokensToday }) => tokensToday))

    return (
        <div className="ai-panel">
            {team.tokensToday === 0 ? (
                <p className="ai-none">No tokens used today</p>
            ) : (
                <>
                    <p className="ai-panel-role">Most first. Choose an agent to see the data.</p>
                    <div className="ai-day">
                        <div className="ai-day-cols" aria-hidden="true">
                            <span>Agent</span>
                            <span>Tokens</span>
                            <span>From cache</span>
                        </div>
                        <ul
                            role="list"
                            onPointerEnter={(event) => event.pointerType === 'mouse' && setIsPointed(true)}
                            onPointerLeave={() => setIsPointed(false)}
                            onFocus={() => setIsFocused(true)}
                            onBlur={(event) => setIsFocused(event.currentTarget.contains(event.relatedTarget))}
                        >
                            {order.map((key) => {
                                const index = AGENTS.findIndex((agent) => agent.key === key)
                                const { tokensToday, cacheToday, isWorking, workingCount } = team.agents[index]
                                const quiet = tokensToday ? '' : 'zero'
                                return (
                                    <li key={key}>
                                        <button
                                            type="button"
                                            className="ai-open"
                                            data-open={`agent:${key}`}
                                            onClick={() => onOpen({ type: 'agent', index, tab: 'data' }, `agent:${key}`)}
                                        >
                                            <span>
                                                <span className="ai-day-row">
                                                    <span className="ai-day-name">
                                                        {firstName(key)}
                                                        {isWorking && <small>{formatWorking(workingCount)}</small>}
                                                    </span>{' '}
                                                    <b className={quiet}>
                                                        {formatTokens(tokensToday)}
                                                        <span className="sr-only"> tokens</span>
                                                    </b>{' '}
                                                    <span className={quiet}>
                                                        {formatTokens(cacheToday)}
                                                        <span className="sr-only"> from cache</span>
                                                    </span>
                                                </span>
                                                <span className="ai-bar block" aria-hidden="true">
                                                    <i style={{ width: `${(100 * tokensToday) / most}%` }} />
                                                </span>
                                            </span>
                                            <ChevronRight size={20} aria-hidden="true" />
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                        <div className="ai-day-row ai-day-sum">
                            <span>All agents</span>
                            <b>{formatTokens(team.tokensToday)}</b>
                            <span>{formatTokens(team.cacheToday)}</span>
                        </div>
                    </div>
                    <p className="ai-note">Cache is text read again at a low cost. It is never part of the tokens.</p>
                </>
            )}
        </div>
    )
}
