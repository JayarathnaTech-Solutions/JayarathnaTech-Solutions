import { workingSince } from '../../../../lib/agentMetrics'
import { agentOf, firstName } from './agentName'
import { formatSoFar, formatTokens, formatWhen } from './format'
import type { IAgentCardProps } from './props'

export const AgentCard = ({ summary, total, now, isOpen, onOpen, onPoint, onFocusChange, buttonRef }: IAgentCardProps) => {
    const { role } = agentOf(summary.agent)
    const { isWorking, workingCount, tokensToday, tokensWeek } = summary
    // Else a job that never recorded its end, so the card and the panel agree.
    const latestJob = summary.latestJob ?? summary.jobs[0]
    const jobText = latestJob?.title ?? 'No jobs yet'
    const workingText = workingCount > 1 ? `${workingCount} working` : 'Working'

    return (
        <button
            ref={buttonRef}
            type="button"
            aria-haspopup="dialog"
            className={`ai-card${isWorking ? ' working' : ''}${isOpen ? ' open' : ''}`}
            onClick={onOpen}
            onMouseEnter={() => onPoint(true)}
            onMouseLeave={() => onPoint(false)}
            onFocus={() => onFocusChange(true)}
            onBlur={() => onFocusChange(false)}
        >
            <span className="ai-row">
                <span className="ai-name">{firstName(summary.agent)}</span>{' '}
                <span className="ai-role">{role}</span>{' '}
                <span className={`ai-state${isWorking ? ' on' : ''}`}>{isWorking ? workingText : 'Idle'}</span>
            </span>{' '}
            <span className={`ai-job${isWorking ? ' now' : ''}`} title={jobText}>{jobText}</span>{' '}
            <span className="ai-row ai-figures">
                <span>
                    <b className={tokensToday ? '' : 'zero'}>{formatTokens(tokensToday)}</b>
                    <span className="sr-only"> tokens </span>today
                    {tokensToday > 0 && total > 0 && (
                        <span className="sr-only">, {Math.round((100 * tokensToday) / total)}% of the team</span>
                    )}
                </span>{' '}
                <span>
                    <b className={tokensWeek ? '' : 'zero'}>{formatTokens(tokensWeek)}</b>
                    <span className="sr-only"> tokens in </span>7 days
                </span>{' '}
                {latestJob && (
                    <time>
                        {isWorking
                            ? formatSoFar(workingSince(latestJob), now)
                            : formatWhen(latestJob.endedAt ?? latestJob.startedAt, now)}
                    </time>
                )}
            </span>
        </button>
    )
}
