import { isWorking, workingSince } from '../../../lib/agentMetrics'
import { agentOf, firstName } from '../dashboard/agents/agentName'
import { formatDuration, formatReadingTime, formatSoFar, formatTokens } from '../dashboard/agents/format'
import type { IAiJobCardProps } from './props'
import './work.css'

/** One job of an AI agent. Read only. */
export const AiJobCard = ({ job, now, cardRef }: IAiJobCardProps) => {
    const working = isWorking(job, now)
    const tokens = Object.values(job.tokensByDay).reduce((sum, day) => sum + day, 0)

    return (
        <article
            ref={cardRef}
            tabIndex={cardRef ? -1 : undefined}
            aria-label={job.title}
            className={`work-job${working ? ' on' : ''}`}
        >
            <span className="work-job-who" aria-hidden="true">
                {agentOf(job.agent).initials}
            </span>
            <div className="min-w-0">
                <h2>{job.title}</h2>
                <p className="work-job-by">{firstName(job.agent)}, AI agent</p>
            </div>
            <p className="work-job-foot">
                {working ? (
                    <span className="work-job-now">Working, {formatSoFar(workingSince(job), now)}</span>
                ) : (
                    <span>
                        Took {formatDuration(job.activeSeconds)}, finished{' '}
                        {formatReadingTime(job.endedAt ?? job.startedAt, now)}
                    </span>
                )}
                {tokens > 0 && (
                    <span>
                        <b>{formatTokens(tokens)}</b> tokens{working && ' so far'}
                    </span>
                )}
            </p>
        </article>
    )
}
