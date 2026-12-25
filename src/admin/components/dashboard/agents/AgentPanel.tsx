import { useRef, useState } from 'react'
import { SlidePanel } from '../../../../components/SlidePanel'
import { isWorking, workingSince } from '../../../../lib/agentMetrics'
import { agentOf, firstName } from './agentName'
import { AgentTabs } from './AgentTabs'
import { formatDayAndTime, formatDuration, formatSoFar, formatTokens } from './format'
import { SkillsView } from './SkillsView'
import { useSkillSaves } from './useSkillSaves'
import type { IAgentJob } from '../../../../types'
import type { IAgentBodyProps, IAgentFiguresProps, IAgentPanelProps, IAgentView, IJobRowProps } from './props'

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
                <span className="ai-now">Working now</span> <span>{formatSoFar(workingSince(job), now)}</span>
            </p>
        ) : (
            // Left "working" when the computer went off in the middle of it.
            <p className="ai-meta">
                <span>{formatDayAndTime(job.startedAt, now)}</span> <span>No end recorded</span>
            </p>
        )}
    </li>
)

const Figures = ({ summary, now, sentBackUnknown, shown, onMore }: IAgentFiguresProps) => {
    const { jobs, jobsDone, averageTokens, averageSeconds, cacheTotal } = summary
    const running = jobs.filter((job) => isWorking(job, now))
    const ordered = [...running, ...jobs.filter((job) => !running.includes(job))]

    const showMore = () => {
        // The button goes away with the last page, and focus would leave the panel with it.
        onMore(ordered.length <= shown + PAGE)
    }

    const figures = [
        ['Average tokens per job', averageTokens === null ? 'None yet' : formatTokens(averageTokens)],
        ['Average time per job', averageSeconds === null ? 'None yet' : formatDuration(averageSeconds)],
        ['Jobs done', jobsDone],
        ['Sent back by QA', sentBackUnknown ? 'Unknown' : summary.sentBack],
    ]

    return (
        <>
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
        </>
    )
}

const AgentBody = ({ summary, now, sentBackUnknown, saves }: IAgentBodyProps) => {
    const [view, setView] = useState<IAgentView>('work')
    // Kept here so a look at Skills does not fold the job list up again.
    const [shown, setShown] = useState(PAGE)
    const workRef = useRef<HTMLDivElement>(null)
    const skillsRef = useRef<HTMLDivElement>(null)
    const { role } = agentOf(summary.agent)

    const showMore = (isLastPage: boolean) => {
        // The button goes away with the last page, and focus would leave the panel with it.
        if (isLastPage) workRef.current?.focus({ preventScroll: true })
        setShown(shown + PAGE)
    }

    // Both stay in the page so each tab has something to control.
    const viewProps = (key: IAgentView) => ({
        id: `ai-view-${key}`,
        role: 'tabpanel',
        className: 'ai-view',
        'aria-labelledby': `ai-tab-${key}`,
        hidden: view !== key,
        // The panel's focus trap counts anything with a tabindex but -1.
        tabIndex: view === key ? 0 : -1,
    })

    return (
        <div className="ai-panel">
            <p className="ai-panel-role">
                {role}, {summary.isWorking ? 'working now' : 'idle'}
            </p>
            <AgentTabs label={firstName(summary.agent)} selected={view} onSelect={setView} />
            <div ref={workRef} {...viewProps('work')}>
                <Figures
                    summary={summary}
                    now={now}
                    sentBackUnknown={sentBackUnknown}
                    shown={shown}
                    onMore={showMore}
                />
            </div>
            <div ref={skillsRef} {...viewProps('skills')}>
                {view === 'skills' && <SkillsView agent={summary.agent} saves={saves} focusTarget={skillsRef} />}
            </div>
        </div>
    )
}

export const AgentPanel = ({ summary, onClose, ...rest }: IAgentPanelProps) => {
    const saves = useSkillSaves()
    const isOpen = summary !== null
    const [opening, setOpening] = useState({ isOpen, count: 0 })

    // A panel still sliding out is reused if opened again, and must start on Work.
    if (opening.isOpen !== isOpen) setOpening({ isOpen, count: opening.count + (isOpen ? 1 : 0) })

    return (
        <SlidePanel open={isOpen} title={summary ? firstName(summary.agent) : ''} onClose={onClose}>
            {summary && (
                <AgentBody key={`${summary.agent}-${opening.count}`} summary={summary} saves={saves} {...rest} />
            )}
        </SlidePanel>
    )
}
