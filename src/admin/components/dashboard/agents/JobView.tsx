import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { AGENTS, isWorking, workingSince } from '../../../../lib/agentMetrics'
import { isCut, oldestFirst, filesNote, sumPacketTotals, topPackets, type IPacketRow } from '../../../../lib/packetView'
import { usePacketStates } from '../../../../lib/useAgentPackets'
import { firstName } from './agentName'
import { formatDayAndTime, formatDuration, formatSoFar, formatTokens } from './format'
import { HeldSections } from './HeldSections'
import { PacketRow } from './PacketRow'
import { SkillsUsed } from './SkillsUsed'
import { DataFailed, LiveLine, NoData, PacketTotals, WaitingRows } from './PacketStates'
import { TopPackets } from './TopPackets'
import { useFeed } from './useFeed'
import type { IJobViewProps } from './props'

// This close to the end counts as seeing it.
const NEAR_END = 80

const isAtEnd = (body: HTMLElement) => body.scrollHeight - body.scrollTop - body.clientHeight < NEAR_END

export const JobView = ({ job, now, store, lostSince, bodyRef }: IJobViewProps) => {
    const [state] = usePacketStates(store, [job.id])
    const documents = state.data ? [state.data] : []
    const [open, setOpen] = useState<Set<string>>(() => new Set())
    const [below, setBelow] = useState({ count: 0, first: '' })
    const list = useRef<HTMLUListElement>(null)
    const bar = useRef<HTMLDivElement>(null)

    // New ones go to the end, so nothing moves.
    const feed = useFeed({
        documents,
        jobIds: [job.id],
        isReady: state.status !== 'loading',
        mayInsert: () => true,
        beforeInsert: (added: IPacketRow[]) => {
            const body = bodyRef.current
            if (!body || isAtEnd(body)) return
            setBelow(({ count, first }) => ({
                count: count + added.length,
                first: count ? first : oldestFirst(added)[0].key,
            }))
        },
    })

    useLayoutEffect(() => {
        const body = bodyRef.current
        if (!body) return
        const seen = () => {
            if (isAtEnd(body)) setBelow({ count: 0, first: '' })
        }
        body.addEventListener('scroll', seen, { passive: true })
        return () => body.removeEventListener('scroll', seen)
    }, [bodyRef])

    const toggle = useCallback(
        (key: string) =>
            setOpen((previous) => {
                const next = new Set(previous)
                if (!next.delete(key)) next.add(key)
                return next
            }),
        [],
    )

    const goBelow = () => {
        const row = list.current?.querySelector<HTMLElement>(`[data-row="${below.first}"]`)
        const body = bodyRef.current
        if (row && body && bar.current) {
            body.scrollTop += row.getBoundingClientRect().top - bar.current.getBoundingClientRect().bottom
            row.focus({ preventScroll: true })
        }
        setBelow({ count: 0, first: '' })
    }

    const running = isWorking(job, now)
    const tokens = Object.values(job.tokensByDay).reduce((sum, value) => sum + value, 0)
    const agent = AGENTS.find(({ key }) => key === job.agent)!.key
    const rows = feed.rows && oldestFirst(feed.rows)

    const content = () => {
        if (!rows && state.status === 'loading') {
            return (
                <>
                    <p role="status" className="ai-live mb-4">
                        Loading the data
                    </p>
                    <PacketTotals totals={null} />
                    <WaitingRows />
                </>
            )
        }
        if (!state.data && state.status === 'failed') return <DataFailed onRetry={() => store.retry([job.id])} />
        if (!state.data || (!state.data.packets.length && !rows?.length)) {
            return <NoData name={firstName(agent)} isRunning={running} />
        }
        const totals = sumPacketTotals(documents)
        const top = topPackets(state.data.packets)
        const cut = isCut(state.data)
        const all = totals.in.count + totals.out.count

        return (
            <div className="ai-feed">
                <PacketTotals totals={totals} />
                <p className="ai-note">{filesNote(totals)}</p>
                <HeldSections
                    contents={[totals.skills.join(), top.map((entry) => `${entry.key} ${entry.tokens}`).join()]}
                    bodyRef={bodyRef}
                >
                    <SkillsUsed ids={totals.skills} isRunning={running} />
                    <TopPackets agent={firstName(agent)} top={top} isCut={cut} />
                </HeldSections>
                <div ref={bar} className="ai-listbar">
                    <h3>In time order</h3>
                    {below.count > 0 && (
                        <button type="button" className="ai-new" onClick={goBelow}>
                            {below.count} new below
                        </button>
                    )}
                </div>
                {cut && (
                    <p className="ai-end">
                        Only the newest 150 of {all} are kept, so this starts part way through the job.
                    </p>
                )}
                <ul ref={list} className="ai-packets" role="list" aria-label="Oldest first">
                    {rows?.map((row) => (
                        <PacketRow
                            key={row.key}
                            row={row}
                            now={now}
                            isOpen={open.has(row.key)}
                            isNew={feed.fresh.has(row.key)}
                            onToggle={toggle}
                        />
                    ))}
                </ul>
                <LiveLine
                    className="ai-end"
                    jobs={[job]}
                    documents={documents}
                    now={now}
                    lostSince={lostSince}
                    isOffline={state.isOffline}
                />
            </div>
        )
    }

    return (
        <div className="ai-panel">
            <div className="ai-view">
                <div className="ai-job-head">
                    <h3>{job.title}</h3>
                    <p className="ai-meta">
                        {running ? (
                            <>
                                <span className="ai-now">Working now</span>{' '}
                                <span>
                                    <b>{formatTokens(tokens)}</b> tokens
                                </span>{' '}
                                <span>{formatSoFar(workingSince(job), now)}</span>
                            </>
                        ) : (
                            <>
                                <span>{formatDayAndTime(job.endedAt ?? job.startedAt, now)}</span>{' '}
                                <span>
                                    <b>{formatTokens(tokens)}</b> tokens
                                </span>{' '}
                                <span>{job.endedAt ? formatDuration(job.activeSeconds) : 'No end recorded'}</span>
                            </>
                        )}
                    </p>
                </div>
                {content()}
            </div>
        </div>
    )
}
