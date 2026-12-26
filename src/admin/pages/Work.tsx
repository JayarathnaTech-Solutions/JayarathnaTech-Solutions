import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { adminCardClass, adminPrimaryButtonClass, adminSecondaryButtonClass } from '../../lib/ui'
import { useAgentTeam } from '../../lib/useAgentTeam'
import { useWork } from '../../lib/useWork'
import { deleteWork, moveWork } from '../../lib/work'
import { canAssignWork, isMine } from '../../lib/workFlow'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { SlidePanel } from '../../components/SlidePanel'
import { useAuth } from '../AuthContext'
import { useNow } from '../components/dashboard/agents/useNow'
import { BillingLoading } from '../components/billing/BillingTable'
import { SelectInput } from '../components/billing/FormParts'
import { AiJobCard } from '../components/work/AiJobCard'
import { listAiJobs } from '../components/work/aiJobs'
import { NoteForm } from '../components/work/NoteForm'
import { WorkCard } from '../components/work/WorkCard'
import { WorkForm } from '../components/work/WorkForm'
import { kindLabels } from '../components/work/workLabels'
import type { IWorkListProps } from '../components/work/props'
import type { IWorkItem, IWorkMove } from '../../types'

const errorClass = 'rounded-xl border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger'

const toggleClass = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200 ${
        active ? 'bg-admin-accent/15 text-admin-accent-light' : 'text-admin-body hover:bg-admin-raised hover:text-white'
    }`

/** How many finished AI jobs show before the rest are asked for, or they would bury the items. */
const DONE_JOBS = 6

const noteClass = 'flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-admin-body'

export const AdminWork = () => {
    const { staff } = useAuth()

    // Listening for the AI jobs is refused to everyone else, so only the admin mounts it.
    return staff.role === 'admin' ? <WorkWithAiJobs /> : <WorkList />
}

const WorkWithAiJobs = () => <WorkList ai={useAgentTeam()} />

const WorkList = ({ ai }: IWorkListProps) => {
    const { staff } = useAuth()
    const now = useNow()
    const [showAll, setShowAll] = useState(false)
    const focusNext = useRef(false)
    const { items, error, reload } = useWork()
    const [mineOnly, setMineOnly] = useState(!canAssignWork(staff.role))
    const [done, setDone] = useState(false)
    const [kind, setKind] = useState('')
    const [project, setProject] = useState('')
    const [panel, setPanel] = useState<{ item: IWorkItem | null } | null>(null)
    const [noting, setNoting] = useState<{ item: IWorkItem; move: IWorkMove } | null>(null)
    const [deleting, setDeleting] = useState<IWorkItem | null>(null)
    const [busyId, setBusyId] = useState<string | null>(null)
    const [saveFailed, setSaveFailed] = useState(false)

    // One spelling per project, however it was typed.
    const projects = [...new Map((items ?? []).filter((item) => item.project).map((item) => [item.project.toLowerCase(), item.project])).values()]
    const visible = (items ?? []).filter(
        (item) =>
            (item.status === 'done') === done &&
            (!mineOnly || isMine(item, staff)) &&
            (kind === '' || item.kind === kind) &&
            (project === '' || item.project.toLowerCase() === project.toLowerCase()),
    )

    // Jobs have nobody assigned and no project.
    const showsAi = ai !== undefined && !mineOnly && project === '' && (kind === '' || kind === 'ai')
    const aiJobs = showsAi && ai.jobs && !ai.error ? listAiJobs(ai.jobs, done, now) : null
    const jobs = aiJobs ?? []
    const shownJobs = done && !showAll ? jobs.slice(0, DONE_JOBS) : jobs

    const showAllJobs = () => {
        focusNext.current = true
        setShowAll(true)
    }

    // The button goes away, so focus moves on to the first job it brought in.
    const takeFocus = (card: HTMLElement | null) => {
        if (!card || !focusNext.current) return
        focusNext.current = false
        card.focus()
    }

    const emptyText = () => {
        if (kind === 'ai') {
            if (!aiJobs) return null
            return done ? 'No AI jobs finished in the last 7 days.' : 'No AI agent is working now.'
        }
        return items && (!showsAi || aiJobs) ? 'Nothing here.' : null
    }
    const hasCards = jobs.length > 0 || visible.length > 0
    const empty = hasCards ? null : emptyText()

    const change = async (itemId: string, action: () => Promise<void>) => {
        setBusyId(itemId)
        setSaveFailed(false)
        try {
            await action()
            await reload()
        } catch {
            setSaveFailed(true)
        } finally {
            setBusyId(null)
        }
    }

    const handleMove = (item: IWorkItem, move: IWorkMove) => {
        if (move.needsNote) setNoting({ item, move })
        else void change(item.id, () => moveWork(item, move, staff, ''))
    }

    // Widens what is shown, or a new item would seem to vanish.
    const handleSaved = (assignee: string) => {
        if (!panel?.item) {
            setDone(false)
            setKind('')
            setProject('')
            if (assignee !== staff.email) setMineOnly(false)
        }
        setPanel(null)
        void reload()
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-white">Work</h1>
                    <p className="mt-1 text-sm text-admin-body">
                        {ai ? 'Tasks, bugs, designs, releases and AI jobs.' : 'Tasks, bugs, designs and releases.'}
                    </p>
                </div>
                <button type="button" onClick={() => setPanel({ item: null })} className={adminPrimaryButtonClass}>
                    <Plus size={16} aria-hidden="true" />
                    New
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div role="group" aria-label="Whose" className="flex gap-1.5">
                    <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly(true)} className={toggleClass(mineOnly)}>
                        Mine
                    </button>
                    <button type="button" aria-pressed={!mineOnly} onClick={() => setMineOnly(false)} className={toggleClass(!mineOnly)}>
                        All
                    </button>
                </div>
                <div role="group" aria-label="State" className="flex gap-1.5">
                    <button type="button" aria-pressed={!done} onClick={() => setDone(false)} className={toggleClass(!done)}>
                        Open
                    </button>
                    <button type="button" aria-pressed={done} onClick={() => setDone(true)} className={toggleClass(done)}>
                        Done
                    </button>
                </div>
            </div>

            <div className="grid max-w-xl gap-3 sm:grid-cols-2">
                <SelectInput
                    id="work-filter-kind"
                    label="Kind"
                    value={kind}
                    onChange={setKind}
                    options={[
                        { value: '', label: 'All kinds' },
                        ...Object.entries(kindLabels).map(([value, label]) => ({ value, label })),
                        ...(ai ? [{ value: 'ai', label: 'AI job' }] : []),
                    ]}
                />
                <SelectInput
                    id="work-filter-project"
                    label="Project"
                    value={project}
                    onChange={setProject}
                    options={[{ value: '', label: 'All projects' }, ...projects.map((name) => ({ value: name, label: name }))]}
                />
            </div>

            {error && (
                <div role="alert" className={`${errorClass} flex flex-wrap items-center justify-between gap-3`}>
                    Couldn’t load the work list. Check your connection.
                    <button type="button" onClick={() => void reload()} className={adminSecondaryButtonClass}>
                        Try again
                    </button>
                </div>
            )}
            {saveFailed && (
                <p role="alert" className={errorClass}>
                    Couldn’t save. The item may have changed, so reload the page and try again.
                </p>
            )}
            {showsAi && ai.error && (
                <div role="alert" className={noteClass}>
                    The AI team’s jobs did not load. The items below are not affected.
                    <button type="button" onClick={ai.retry} className={`${adminSecondaryButtonClass} min-h-11`}>
                        Try again
                    </button>
                </div>
            )}
            {showsAi && !ai.error && !ai.jobs && (
                <p role="status" className={noteClass}>
                    Loading the AI team’s jobs
                </p>
            )}
            {!error && !items && kind !== 'ai' && <BillingLoading />}
            {hasCards && (
                <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
                    {shownJobs.map((job, index) => (
                        <AiJobCard
                            key={job.id}
                            job={job}
                            now={now}
                            cardRef={showAll && done && index === DONE_JOBS ? takeFocus : undefined}
                        />
                    ))}
                    {shownJobs.length < jobs.length && (
                        <button
                            type="button"
                            onClick={showAllJobs}
                            className={`${adminSecondaryButtonClass} col-span-full min-h-11 justify-center`}
                        >
                            Show all {jobs.length} AI jobs
                        </button>
                    )}
                    {visible.map((item) => (
                        <WorkCard
                            key={item.id}
                            item={item}
                            staff={staff}
                            busy={busyId !== null}
                            onMove={(move) => handleMove(item, move)}
                            onEdit={() => setPanel({ item })}
                            onDelete={() => setDeleting(item)}
                        />
                    ))}
                </div>
            )}
            {empty && <p className={`${adminCardClass} px-4 py-12 text-center text-sm text-admin-body`}>{empty}</p>}

            <SlidePanel open={panel !== null} title={panel?.item ? 'Edit item' : 'New item'} onClose={() => setPanel(null)}>
                {panel && (
                    <WorkForm item={panel.item} staff={staff} projects={projects} onSaved={handleSaved} onCancel={() => setPanel(null)} />
                )}
            </SlidePanel>
            <SlidePanel open={noting !== null} title={noting ? `${noting.move.label}: ${noting.item.title}` : ''} onClose={() => setNoting(null)}>
                {noting && (
                    <NoteForm
                        move={noting.move}
                        onSend={async (note) => {
                            await moveWork(noting.item, noting.move, staff, note)
                            setNoting(null)
                            await reload()
                        }}
                        onCancel={() => setNoting(null)}
                    />
                )}
            </SlidePanel>
            <ConfirmDialog
                open={deleting !== null}
                title="Delete this item?"
                message={deleting ? `${deleting.title} will be removed for good.` : ''}
                onConfirm={() => {
                    if (!deleting) return
                    setDeleting(null)
                    void change(deleting.id, () => deleteWork(deleting.id))
                }}
                onCancel={() => setDeleting(null)}
            />
        </div>
    )
}
