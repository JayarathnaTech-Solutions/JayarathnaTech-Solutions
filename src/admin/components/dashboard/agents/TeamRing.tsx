import type { CSSProperties } from 'react'
import { linkPath, nodePoint, ringTicks, tickLine } from '../../../../lib/agentRing'
import { AGENTS } from '../../../../lib/agentMetrics'
import { ChevronRight } from 'lucide-react'
import { firstName } from './agentName'
import { formatTokens } from './format'
import { PacketDots } from './PacketDots'
import { RingTargets } from './RingTargets'
import { RingUnder } from './RingUnder'
import { tickMask } from './tickMask'
import { useCountUp } from './useCountUp'
import type { ITeamRingProps } from './props'

// Where each tick falls, clockwise, and so when it lights in the intro.
const order = (index: number, tick: number) =>
    ({ '--index': index, '--order': index * 20 + tick }) as CSSProperties

export const TeamRing = (props: ITeamRingProps) => {
    const { team, hasJobs, now, intro, hotIndex, openIndex, line, isMiddleHot, lostSince, store } = props
    const { onOpen, onPoint, onPickLine, onOpenLine, onPointMiddle, onOpenToday } = props
    const { tokensToday, cacheToday } = team
    const shownTokens = useCountUp(tokensToday, intro)

    return (
        <div className="ai-ring">
            <div className="ai-ring-in">
                <svg width="400" height="472" aria-hidden="true">
                    {team.agents.map((summary, index) => {
                        const hot = hotIndex === index ? ' hot' : ''
                        return (
                            <g key={summary.agent}>
                                {ringTicks(index, summary.tokensToday, tokensToday).map(({ lit }, tick) => (
                                    // A tick is its place on the ring, so the place is its identity.
                                    <g key={tick}>
                                        <line className={`ai-tick${hot}`} {...tickLine(index, tick, false)} />
                                        {/* Always there, so lighting and going out can fade. */}
                                        <line
                                            className={`ai-lit${lit ? ' on' : ''}${hot}`}
                                            style={order(index, tick)}
                                            {...tickLine(index, tick, true)}
                                        />
                                    </g>
                                ))}
                                <path
                                    className={`ai-link${summary.isWorking ? ' on' : ''}${hot}${line?.index === index ? ' pick' : ''}`}
                                    style={order(index, 0)}
                                    d={linkPath(index)}
                                    // Lets the intro draw any line with one dash of length 1.
                                    pathLength={intro ? 1 : undefined}
                                />
                            </g>
                        )
                    })}
                    <circle className={`ai-inner${isMiddleHot ? ' hot' : ''}`} cx="200" cy="220" r="86" />
                </svg>
                <div className="ai-sweep" style={{ maskImage: tickMask }} aria-hidden="true">
                    <i />
                </div>
                <svg className="ai-orbit" width="188" height="188" aria-hidden="true">
                    <circle cx="94" cy="94" r="92" />
                </svg>
                {/* The cards say the same, so the circles are for the pointer only. */}
                <div aria-hidden="true">
                    {team.agents.map((summary, index) => {
                        const { x, y } = nodePoint(index)
                        const classes = [
                            'ai-node',
                            summary.tokensToday > 0 && 'has',
                            summary.isWorking && 'working',
                            openIndex === index && 'open',
                            hotIndex === index && 'hot',
                            line?.index === index && line.byKey && 'pick',
                        ]
                        return (
                            <span
                                key={summary.agent}
                                className={classes.filter(Boolean).join(' ')}
                                style={{ left: x, top: y, ...order(index, 0) }}
                                onClick={() => onOpen(index)}
                                onMouseEnter={() => onPoint(index)}
                                onMouseLeave={() => onPoint(null)}
                            >
                                {AGENTS[index].initials}
                                {summary.workingCount > 1 && <b className="ai-count">×{summary.workingCount}</b>}
                            </span>
                        )
                    })}
                </div>
                <RingTargets onOpen={onOpen} onPoint={onPoint} onPickLine={onPickLine} onOpenLine={onOpenLine} />
                <button
                    type="button"
                    className="ai-mid"
                    aria-haspopup="dialog"
                    onClick={(event) => {
                        // Some browsers don't focus a clicked button, and the panel returns focus.
                        event.currentTarget.focus()
                        onOpenToday()
                    }}
                    onPointerEnter={() => onPointMiddle(true)}
                    onPointerLeave={() => onPointMiddle(false)}
                    onFocus={() => onPointMiddle(true)}
                    onBlur={() => onPointMiddle(false)}
                >
                    <strong>
                        <span className="sr-only">{formatTokens(tokensToday)}</span>
                        <span aria-hidden="true" data-testid="ai-total-shown">
                            {formatTokens(shownTokens)}
                        </span>
                    </strong>{' '}
                    <span className="ai-mid-label">
                        tokens today
                        <ChevronRight size={14} aria-hidden="true" />
                    </span>{' '}
                    {cacheToday > 0 && <small>{formatTokens(cacheToday)} read from cache</small>}
                </button>
                <RingUnder
                    team={team}
                    hasJobs={hasJobs}
                    now={now}
                    lostSince={lostSince}
                    hint={line ? `See ${firstName(team.agents[line.index].agent)}’s data` : isMiddleHot ? 'See today by agent' : null}
                />
                <PacketDots store={store} />
            </div>
        </div>
    )
}
