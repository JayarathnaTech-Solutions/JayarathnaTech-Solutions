import { useRef, useState } from 'react'
import { SlidePanel } from '../../../../components/SlidePanel'
import { isWorking } from '../../../../lib/agentMetrics'
import { agentOf, firstName } from './agentName'
import { formatDayAndTime, formatDuration, formatSoFar, formatTokens } from './format'
import type { IAgentJob } from '../../../../types'
import type { IAgentFiguresProps, IAgentPanelProps, IJobRowProps } from './props'

const PAGE = 20

const tokensOf = (job: IAgentJob) => Object.values(job.tokensByDay).reduce((sum, tokens) => sum + tokens, 0)

const JobRow = ({ job, now }: IJobRowProps) => (
    <li>
        <p className="ai-title">{job.title}</p>
        {job.status === 'done' ? (
            <p className="ai-meta">
                <span>{formatDayAndTime(job.endedAt ?? job.startedAt, now)}</span>{' '}
                <span>
                    <b>{formatTokens(tokensOf(job))}</b> tokens
                </span>{' '}
                <span>{formatDuration(job.activeSeconds)}</span>
            </p>
        ) : isWorking(job, now) ? (
            <p className="ai-meta">
                <span className="ai-now">Working now</span> <span>{formatSoFar(job.startedAt, now)}</span>
            </p>
        ) : (
            // Left "working" when the computer went off in the middle of it.
            <p className="ai-meta">
                <span>{formatDayAndTime(job.startedAt, now)}</span> <span>No end recorded</span>
            </p>
        )}
    </li>
)

const Figures = ({ summary, now, sentBackUnknown }: IAgentFiguresProps) => {
    const [shown, setShown] = useState(PAGE)
    const panelRef = useRef<HTMLDivElement>(null)
    const { jobs, jobsDone, averageTokens, averageSeconds, cacheTotal } = summary
    const { role } = agentOf(summary.agent)
    const running = jobs.filter((job) => isWorking(job, now))
    const ordered = [...running, ...jobs.filter((job) => !running.includes(job))]

    const showMore = () => {
        // The button goes away with the last page, and focus would leave the panel with it.
        if (ordered.length <= shown + PAGE) panelRef.current?.focus({ preventScroll: true })
        setShown(shown + PAGE)
    }

    const figures = [
        ['Average tokens per job', averageTokens === null ? 'None yet' : formatTokens(averageTokens)],
        ['Average time per job', averageSeconds === null ? 'None yet' : formatDuration(averageSeconds)],
        ['Jobs done', jobsDone],
        ['Sent back by QA', sentBackUnknown ? 'Unknown' : summary.sentBack],
    ]

    return (
        <div ref={panelRef} className="ai-panel" tabIndex={0} role="region" aria-label="Figures and jobs">
            <p className="ai-panel-role">
                {role}, {summary.isWorking ? 'working now' : 'idle'}
            </p>
            <h3>Efficiency</h3>
            <dl className="ai-efficiency">
                {figures.map(([label, value]) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="ai-note">
                {jobsDone === 0
                    ? 'Figures appear when the first job ends.'
                    : `From ${jobsDone === 1 ? '1 finished job' : `${jobsDone} finished jobs`}.`}
                {jobsDone > 0 && cacheTotal > 0 && ` ${formatTokens(cacheTotal)} more tokens were read from cache.`}
            </p>
            <h3>Jobs</h3>
            {ordered.length === 0 ? (
                <p className="ai-none">No jobs yet</p>
            ) : (
                <ul className="ai-jobs">
                    {ordered.slice(0, shown).map((job) => (
                        <JobRow key={job.id} job={job} now={now} />
                    ))}
                </ul>
            )}
            {ordered.length > shown && (
                <button type="button" className="ai-button ai-more" onClick={showMore}>
                    Show more
                </button>
            )}
        </div>
    )
}

export const AgentPanel = ({ summary, onClose, ...rest }: IAgentPanelProps) => (
    <SlidePanel
        open={summary !== null}
        title={summary ? firstName(summary.agent) : ''}
        onClose={onClose}
    >
        {summary && <Figures key={summary.agent} summary={summary} {...rest} />}
    </SlidePanel>
)
