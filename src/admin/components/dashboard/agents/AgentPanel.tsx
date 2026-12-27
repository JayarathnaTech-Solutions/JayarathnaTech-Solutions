import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { SlidePanel } from '../../../../components/SlidePanel'
import { AGENTS, isWorking, workingSince } from '../../../../lib/agentMetrics'
import { agentOf, firstName } from './agentName'
import { DataView } from './DataView'
import { JobView } from './JobView'
import { TodayView } from './TodayView'
import { AgentTabs } from './AgentTabs'
import { formatDayAndTime, formatDuration, formatSoFar, formatTokens, formatWorking } from './format'
import { SkillsView } from './SkillsView'
import { useSkillSaves } from './useSkillSaves'
import type { IAgentJob } from '../../../../types'
import type {
    IAgentBodyProps,
    IAgentFiguresProps,
    IAgentPanelProps,
    IAgentView,
    IJobRowProps,
    IPanelView,
    IStackEntry,
} from './props'

const PAGE = 20

const tokensOf = (job: IAgentJob) => Object.values(job.tokensByDay).reduce((sum, tokens) => sum + tokens, 0)

const JobMeta = ({ job, now }: Pick<IJobRowProps, 'job' | 'now'>) => (
    <>
        {job.status === 'done' ? (
            <span className="ai-meta">
                <span>{formatDayAndTime(job.endedAt ?? job.startedAt, now)}</span>{' '}
                <span>
                    <b>{formatTokens(tokensOf(job))}</b> tokens
                </span>{' '}
                <span>{formatDuration(job.activeSeconds)}</span>
            </span>
        ) : isWorking(job, now) ? (
            <span className="ai-meta">
                <span className="ai-now">Working now</span> <span>{formatSoFar(workingSince(job), now)}</span>
            </span>
        ) : (
            // Left "working" when the computer went off in the middle of it.
            <span className="ai-meta">
                <span>{formatDayAndTime(job.startedAt, now)}</span> <span>No end recorded</span>
            </span>
        )}
    </>
)

const JobRow = ({ job, now, onOpen }: IJobRowProps) => (
    <li>
        <button type="button" className="ai-open" data-open={`job:${job.id}`} onClick={() => onOpen(job)}>
            <span>
                <span className="ai-title">{job.title}</span> <JobMeta job={job} now={now} />
            </span>
            <ChevronRight size={20} aria-hidden="true" />
        </button>
    </li>
)



const Figures = ({ summary, now, sentBackUnknown, shown, onMore, onOpenJob }: IAgentFiguresProps) => {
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
                        <JobRow key={job.id} job={job} now={now} onOpen={onOpenJob} />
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

const AgentBody = (props: IAgentBodyProps) => {
    const { summary, index, now, sentBackUnknown, saves, view, onTab, onOpen } = props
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
                {role}, {summary.isWorking ? `${formatWorking(summary.workingCount).toLowerCase()} now` : 'idle'}
            </p>
            <AgentTabs label={firstName(summary.agent)} selected={view} onSelect={onTab} />
            <div ref={workRef} {...viewProps('work')}>
                <Figures
                    summary={summary}
                    now={now}
                    sentBackUnknown={sentBackUnknown}
                    shown={shown}
                    onMore={showMore}
                    onOpenJob={(job) => onOpen({ type: 'job', index, jobId: job.id }, `job:${job.id}`)}
                />
            </div>
            <div {...viewProps('data')}>
                {view === 'data' && (
                    <DataView
                        summary={summary}
                        index={index}
                        now={now}
                        store={props.store}
                        lostSince={props.lostSince}
                        bodyRef={props.bodyRef}
                        isOnTop={props.isOnTop}
                        onOpen={onOpen}
                    />
                )}
            </div>
            <div ref={skillsRef} {...viewProps('skills')}>
                {view === 'skills' && <SkillsView agent={summary.agent} saves={saves} focusTarget={skillsRef} />}
            </div>
        </div>
    )
}

const titleOf = (view: IPanelView) =>
    view.type === 'today'
        ? 'Tokens today'
        : view.type === 'agent'
          ? firstName(AGENTS[view.index].key)
          : `${firstName(AGENTS[view.index].key)}’s job`

const backLabelOf = (below: IStackEntry) => `Back to ${below.type === 'job' ? 'the job' : titleOf(below)}`

export const AgentPanel = (props: IAgentPanelProps) => {
    const { team, stack, now, sentBackUnknown, store, lostSince, onPush, onBack, onTab, onClose } = props
    const saves = useSkillSaves()
    const bodyRef = useRef<HTMLDivElement>(null)
    const backRef = useRef<HTMLButtonElement>(null)
    const depth = useRef(0)
    const top = team ? stack[stack.length - 1] : undefined
    const below = stack[stack.length - 2]

    // A new view starts at the top; the one come back to is as it was left.
    useLayoutEffect(() => {
        const from = depth.current
        depth.current = top ? stack.length : 0
        const body = bodyRef.current
        if (!top || !body || from === 0 || from === stack.length) return
        if (stack.length > from) {
            body.scrollTop = 0
            backRef.current?.focus()
            return
        }
        body.scrollTop = top.scroll ?? 0
        const opened = body.querySelector<HTMLElement>(`[data-view="${top.key}"] [data-open="${top.from}"]`)
        const close = body.closest('[role="dialog"]')?.querySelector<HTMLElement>('[aria-label="Close"]')
        ;(opened ?? close)?.focus({ preventScroll: true })
    })

    const open = (view: IPanelView, from: string) => onPush(view, from, bodyRef.current?.scrollTop ?? 0)

    const content = (view: IStackEntry) => {
        if (!team) return null
        if (view.type === 'today') return <TodayView team={team} onOpen={open} />
        if (view.type === 'job') {
            const job = team.agents[view.index].jobs.find(({ id }) => id === view.jobId)
            if (!job) return null
            return <JobView job={job} now={now} store={store} lostSince={lostSince} bodyRef={bodyRef} />
        }
        return (
            <AgentBody
                summary={team.agents[view.index]}
                index={view.index}
                now={now}
                sentBackUnknown={sentBackUnknown}
                saves={saves}
                view={view.tab}
                store={store}
                lostSince={lostSince}
                bodyRef={bodyRef}
                isOnTop={view === top}
                onTab={(tab) => onTab(view.key, tab)}
                onOpen={open}
            />
        )
    }

    return (
        <SlidePanel
            open={Boolean(top)}
            title={top ? titleOf(top) : ''}
            onClose={onClose}
            onBack={top && below ? onBack : undefined}
            backLabel={below ? backLabelOf(below) : undefined}
            backRef={backRef}
            bodyRef={bodyRef}
        >
            {/* The views underneath stay, so that going back finds them as they were. */}
            {top &&
                stack.map((view) => (
                    <div key={view.key} data-view={view.key} className="ai-stacked" hidden={view !== top}>
                        {content(view)}
                    </div>
                ))}
        </SlidePanel>
    )
}
