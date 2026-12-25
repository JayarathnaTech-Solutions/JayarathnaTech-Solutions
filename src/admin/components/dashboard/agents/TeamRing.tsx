import { linkPath, nodePoint, ringTicks } from '../../../../lib/agentRing'
import { AGENTS } from '../../../../lib/agentMetrics'
import { firstName } from './agentName'
import { formatTokens, formatWhen } from './format'
import type { IAgentTeamSummary } from '../../../../types'
import type { ITeamRingProps } from './props'

const headline = (team: IAgentTeamSummary, hasJobs: boolean) => {
    if (!hasJobs) return 'No jobs recorded yet'
    const working = team.agents.filter((summary) => summary.isWorking)
    if (working.length === 0) return 'Nobody is working now'
    return working.length === 1 ? `${firstName(working[0].agent)} is working` : `${working.length} agents are working`
}

export const TeamRing = ({ team, hasJobs, now, hotIndex, openIndex, onOpen, onPoint }: ITeamRingProps) => {
    const { lastJob, tokensToday, cacheToday } = team

    return (
        <div className="ai-ring">
            <div className="ai-ring-in">
                <svg width="400" height="472" aria-hidden="true">
                    {team.agents.map((summary, index) => {
                        const hot = hotIndex === index ? ' hot' : ''
                        return (
                            <g key={summary.agent}>
                                {ringTicks(index, summary.tokensToday, tokensToday).map(({ lit, ...line }, tick) => (
                                    // A tick is its place on the ring, so the place is its identity.
                                    <line key={tick} className={`ai-tick${lit ? ' lit' : ''}${hot}`} {...line} />
                                ))}
                                <path className={`ai-link${summary.isWorking ? ' on' : ''}${hot}`} d={linkPath(index)} />
                            </g>
                        )
                    })}
                    <circle className="ai-inner" cx="200" cy="196" r="86" />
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
                        ]
                        return (
                            <span
                                key={summary.agent}
                                className={classes.filter(Boolean).join(' ')}
                                style={{ left: x, top: y }}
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
                    <strong>{formatTokens(tokensToday)}</strong>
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
