import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { dataJobs, isWorking } from '../../../../lib/agentMetrics'
import { isCut, newestFirst, filesNote, sumPacketTotals, type IPacketRow } from '../../../../lib/packetView'
import { usePacketStates } from '../../../../lib/useAgentPackets'
import { firstName } from './agentName'
import { PacketRow } from './PacketRow'
import { HeldSections } from './HeldSections'
import { SkillsUsed } from './SkillsUsed'
import { DataFailed, LiveLine, NoData, PacketTotals, WaitingRows } from './PacketStates'
import { useFeed } from './useFeed'
import type { IDataViewProps } from './props'

const FILTERS = [
    ['all', 'All'],
    ['in', 'Received'],
    ['out', 'Sent'],
] as const

type IFilter = (typeof FILTERS)[number][0]

export const DataView = ({ summary, index, now, store, lostSince, bodyRef, isOnTop, onOpen }: IDataViewProps) => {
    const jobs = dataJobs(summary, now)
    const ids = jobs.map((job) => job.id)
    const states = usePacketStates(store, ids)
    const documents = states.flatMap((state) => (state.data ? [state.data] : []))
    const isLoading = states.some((state) => state.status === 'loading')

    const [filter, setFilter] = useState<IFilter>('all')
    const [open, setOpen] = useState<Set<string>>(() => new Set())
    const bar = useRef<HTMLDivElement>(null)
    const list = useRef<HTMLUListElement>(null)
    const isPointed = useRef(false)
    const heightBefore = useRef<number | null>(null)
    const goToTop = useRef<'focus' | 'scroll' | null>(null)
    const focusedRow = useRef<string | null>(null)

    const jobsKey = ids.join(' ')

    /** How far the top of the list has gone up under the filter bar. */
    const hiddenAbove = () =>
        list.current && bar.current
            ? bar.current.getBoundingClientRect().bottom - list.current.getBoundingClientRect().top
            : 0

    const feed = useFeed({
        documents,
        jobIds: ids,
        isReady: !isLoading,
        mayInsert: () =>
            isOnTop && !isPointed.current && !open.size && !list.current?.contains(document.activeElement) && hiddenAbove() <= 2,
        beforeInsert: () => {
            heightBefore.current = list.current?.offsetHeight ?? null
        },
    })

    const isKnown = (key: string) => feed.known.some((row) => row.key === key)
    // A row that is gone takes its details with it.
    if (![...open].every(isKnown)) setOpen(new Set([...open].filter(isKnown)))

    const matches = ({ packet }: IPacketRow) => filter === 'all' || packet.direction === filter
    const rows = feed.rows && newestFirst(feed.rows.filter(matches))
    const waiting = feed.waiting.filter(matches).length

    useLayoutEffect(() => {
        const element = list.current
        if (!element) return
        if (goToTop.current) {
            if (bodyRef.current) bodyRef.current.scrollTop -= hiddenAbove()
            if (goToTop.current === 'focus') element.querySelector('button')?.focus({ preventScroll: true })
            goToTop.current = null
        }
        // The rows below slide down by what came in above them.
        if (heightBefore.current !== null && element.offsetHeight !== heightBefore.current) {
            element.style.setProperty('--by', `${element.offsetHeight - heightBefore.current}px`)
            element.classList.remove('shift')
            void element.offsetWidth
            element.classList.add('shift')
            heightBefore.current = null
        }
    })

    // A list that went away never said that the pointer left it.
    useLayoutEffect(() => {
        isPointed.current = false
    }, [jobsKey])

    // Focus on a row that is gone must not fall to the page.
    useLayoutEffect(() => {
        const key = focusedRow.current
        if (!key || isKnown(key)) return
        focusedRow.current = null
        if (!isOnTop || (document.activeElement && document.activeElement !== document.body)) return
        const target = list.current ?? document.getElementById('ai-tab-data')
        target?.focus({ preventScroll: true })
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of rows removes one.
    }, [feed.known])

    const toggle = useCallback(
        (key: string) =>
            setOpen((previous) => {
                const next = new Set(previous)
                if (!next.delete(key)) next.add(key)
                return next
            }),
        [],
    )

    const openJob = (row: IPacketRow) => onOpen({ type: 'job', index, jobId: row.jobId }, `packet:${row.key}`)

    const showNew = () => {
        goToTop.current = 'focus'
        feed.insert(feed.waiting)
    }

    const choose = (next: IFilter) => {
        if (hiddenAbove() > 0) goToTop.current = 'scroll'
        setOpen(new Set())
        feed.insert(feed.waiting, false)
        setFilter(next)
    }

    if (!jobs.length) return <p className="ai-none">No jobs yet</p>

    const isRunning = jobs.some((job) => isWorking(job, now))
    const isFailed = !isLoading && !documents.length && states.some((state) => state.status === 'failed')
    const line = { jobs, documents, now, lostSince, isOffline: states.some((state) => state.isOffline) }

    if (!feed.rows?.length && isLoading) {
        return (
            <>
                <div className="ai-live" role="status">
                    {lostSince ? <b className="ai-lost">Connection lost</b> : 'Loading the data'}
                </div>
                <div className="my-4">
                    <PacketTotals totals={null} />
                </div>
                <WaitingRows />
            </>
        )
    }

    if (isFailed) return <DataFailed onRetry={() => store.retry(ids)} />

    const source = (
        <button
            type="button"
            className="ai-open ai-source"
            data-open="source"
            onClick={() => onOpen({ type: 'job', index, jobId: jobs[0].id }, 'source')}
        >
            <span>
                <span className="ai-meta">
                    <span>
                        {jobs.length > 1
                            ? `From ${jobs.length} jobs working now`
                            : isRunning
                              ? 'From the job working now'
                              : 'From the last job'}
                    </span>
                </span>{' '}
                <span className="ai-title">{jobs[0].title}</span>
            </span>
            <ChevronRight size={20} aria-hidden="true" />
        </button>
    )

    if (!feed.rows?.length && !documents.some((document) => document.packets.length)) {
        return (
            <>
                {isRunning && <LiveLine {...line} />}
                {source}
                <NoData name={firstName(summary.agent)} isRunning={isRunning} />
            </>
        )
    }

    const totals = sumPacketTotals(documents)
    const cut = documents.some(isCut)

    return (
        <div className="ai-feed">
            <LiveLine {...line} />
            {source}
            <PacketTotals totals={totals} />
            <p className="ai-note">{filesNote(totals)}</p>
            <HeldSections contents={[totals.skills.join()]} bodyRef={bodyRef}>
                <SkillsUsed ids={totals.skills} isRunning={isRunning} />
            </HeldSections>
            <div ref={bar} className="ai-listbar">
                <div className="ai-filter" role="group" aria-label="Show">
                    {FILTERS.map(([key, word]) => (
                        <button
                            key={key}
                            type="button"
                            data-word={word}
                            aria-pressed={key === filter}
                            onClick={() => choose(key)}
                        >
                            {word}
                        </button>
                    ))}
                </div>
                {waiting > 0 && (
                    <button type="button" className="ai-new" onClick={showNew}>
                        Show {waiting} new
                    </button>
                )}
            </div>
            <ul
                ref={list}
                className="ai-packets"
                role="list"
                aria-label="Newest first"
                tabIndex={-1}
                onFocus={(event) => {
                    const row = event.target.closest('li')?.querySelector<HTMLElement>('[data-row]')
                    focusedRow.current = row?.dataset.row ?? null
                }}
                onBlur={(event) => {
                    // A removed row blurs to nowhere, and must still be remembered.
                    if (event.relatedTarget) focusedRow.current = null
                }}
                onPointerOver={(event) => {
                    isPointed.current = event.pointerType === 'mouse'
                }}
                onPointerLeave={() => {
                    isPointed.current = false
                }}
            >
                {rows?.map((row) => (
                    <PacketRow
                        key={row.key}
                        row={row}
                        now={now}
                        isOpen={open.has(row.key)}
                        isNew={feed.fresh.has(row.key)}
                        jobTitle={jobs.find((job) => job.id === row.jobId)?.title ?? 'Open the job'}
                        onToggle={toggle}
                        onOpenJob={openJob}
                    />
                ))}
            </ul>
            <p className="ai-end">
                {rows && !rows.length
                    ? filter === 'out'
                        ? 'Nothing sent yet.'
                        : 'Nothing received yet.'
                    : cut
                      ? `Only the newest 150 are kept. This job received and sent ${totals.in.count + totals.out.count} in all.`
                      : !isRunning && (rows?.length ?? 0) > 8
                        ? 'That is everything from this job.'
                        : ''}
            </p>
        </div>
    )
}
