import type { CSSProperties } from 'react'
import { linkPath, linkPoints, nodePoint, ringTicks, tickLine } from '../../../../lib/agentRing'
import { AGENTS } from '../../../../lib/agentMetrics'
import { firstName } from './agentName'
import { formatTokens, formatWhen } from './format'
import type { IAgentTeamSummary } from '../../../../types'
import { tickMask } from './tickMask'
import { useCountUp } from './useCountUp'
import type { ITeamRingProps } from './props'

const headline = (team: IAgentTeamSummary, hasJobs: boolean) => {
    if (!hasJobs) return 'No jobs recorded yet'
    const working = team.agents.filter((summary) => summary.isWorking)
    if (working.length === 0) return 'Nobody is working now'
    return working.length === 1 ? `${firstName(working[0].agent)} is working` : `${working.length} agents are working`
}

// Where each tick falls, clockwise, and so when it lights in the intro.
const order = (index: number, tick: number) =>
    ({ '--index': index, '--order': index * 20 + tick }) as CSSProperties

/** The three points of an agent's line, for the dot's keyframes. */
const route = (index: number) => {
    const [card, bend, ring] = linkPoints(index)
    return {
        '--card-x': `${card.x}px`,
        '--card-y': `${card.y}px`,
        '--bend-x': `${bend.x}px`,
        '--ring-x': `${ring.x}px`,
        '--ring-y': `${ring.y}px`,
        '--index': index,
    } as CSSProperties
}

export const TeamRing = ({ team, hasJobs, now, intro, hotIndex, openIndex, onOpen, onPoint }: ITeamRingProps) => {
    const { lastJob, tokensToday, cacheToday } = team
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
                                    className={`ai-link${summary.isWorking ? ' on' : ''}${hot}`}
                                    style={order(index, 0)}
                                    d={linkPath(index)}
                                    // Lets the intro draw any line with one dash of length 1.
                                    pathLength={intro ? 1 : undefined}
                                />
                            </g>
                        )
                    })}
                    <circle className="ai-inner" cx="200" cy="196" r="86" />
                </svg>
                <div className="ai-sweep" style={{ maskImage: tickMask }} aria-hidden="true">
                    <i />
                </div>
                <svg className="ai-orbit" width="188" height="188" aria-hidden="true">
                    <circle cx="94" cy="94" r="92" />
                </svg>
                {/* A dot from each agent who has worked today, on its way to the ring. */}
                {team.agents.map(
                    (summary, index) =>
                        (summary.isWorking || summary.tokensToday > 0) && (
                            <span
                                key={summary.agent}
                                className={`ai-dot${summary.isWorking ? ' on' : ''}`}
                                style={route(index)}
                                aria-hidden="true"
                            />
                        ),
                )}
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
                            </span>
                        )
                    })}
                </div>
                <div className="ai-mid">
                    <strong>
                        <span className="sr-only">{formatTokens(tokensToday)}</span>
                        <span aria-hidden="true" data-testid="ai-total-shown">
                            {formatTokens(shownTokens)}
                        </span>
                    </strong>
                    <span>tokens today</span>
                    {cacheToday > 0 && <small>{formatTokens(cacheToday)} read from cache</small>}
                </div>
                <div className="ai-under">
                    <h3 role="status">{headline(team, hasJobs)}</h3>
                    {!hasJobs && <p>Figures appear when a team job ends</p>}
                    {hasJobs && lastJob && (
                        <p>
                            Last job: {firstName(lastJob.agent)}, {formatWhen(lastJob.endedAt ?? lastJob.startedAt, now)}
                        </p>
                    )}
                    {tokensToday > 0 && <small>Each tick is 5% of today&rsquo;s tokens</small>}
                </div>
            </div>
        </div>
    )
}
