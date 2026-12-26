import { isLive, formatSize } from '../../../../lib/packetView'
import { isWorking } from '../../../../lib/agentMetrics'
import { formatClock, formatDayAndTime } from './format'
import { PacketMark } from './PacketMark'
import type { ILiveLineProps, IPacketTotalsProps } from './props'

const latest = (times: string[]) => times.reduce((a, b) => (a > b ? a : b), '')

/** Only the word is a status: a time beside it would be read out every few seconds. */
export const LiveLine = ({ jobs, documents, now, lostSince, isOffline, className = '' }: ILiveLineProps) => {
    const isRunning = jobs.some((job) => isWorking(job, now))
    const changed = latest(documents.flatMap(({ packets }) => packets.map((packet) => packet.at)))
    const isNow = !isOffline && documents.some((document) => isLive(document.updatedAt, now))
    const ended = latest(jobs.map((job) => job.endedAt ?? ''))

    const [word, tone, detail] = lostSince
        ? ['Connection lost', 'ai-lost', `Shows data up to ${formatClock(lostSince)}`]
        : isRunning
          ? [
                isNow ? 'Live' : 'Working',
                isNow ? 'on' : '',
                changed && `Last change ${formatClock(new Date(changed))}`,
            ]
          : ended
            ? ['Finished', '', formatDayAndTime(ended, now)]
            : ['No end recorded', '', changed && `Last change ${formatClock(new Date(changed))}`]

    return (
        <div className={`ai-live ${className}`}>
            <b role="status" className={tone}>
                {word}
            </b>
            {detail && <span>{detail}</span>}
        </div>
    )
}

export const PacketTotals = ({ totals }: IPacketTotalsProps) => (
    <dl className="ai-totals" aria-hidden={totals ? undefined : true}>
        {(['in', 'out'] as const).map((direction) => (
            <div key={direction}>
                <dt>
                    <PacketMark direction={direction} />
                    {direction === 'in' ? 'Received' : 'Sent'}
                </dt>
                {totals ? (
                    <>
                        <dd>{totals[direction].count}</dd>
                        <dd>{formatSize(totals[direction].size)} in all</dd>
                    </>
                ) : (
                    <dd className="ai-block" />
                )}
            </div>
        ))}
    </dl>
)

export const WaitingRows = () => (
    <div aria-hidden="true">
        {[0, 1, 2, 3].map((row) => (
            <div key={row} className="ai-wait">
                <div className="ai-block w-3/5" />
                <div className="ai-block w-1/3" />
            </div>
        ))}
    </div>
)

export const DataFailed = ({ onRetry }: { onRetry: () => void }) => (
    <div className="ai-empty" role="alert">
        <h3>The data did not load</h3>
        <p>The agents are not affected. Check your connection and try again.</p>
        <button type="button" className="ai-button" onClick={onRetry}>
            Try again
        </button>
    </div>
)

export const NoData = ({ name, isRunning }: { name: string; isRunning: boolean }) => (
    <div className="ai-empty">
        <h3>{isRunning ? 'Nothing yet' : 'No data for this job'}</h3>
        <p>
            {isRunning
                ? `${name} has just started. What comes in and goes out shows here within a few seconds.`
                : 'It ran before the team’s data was saved. Its tokens and time are still here.'}
        </p>
    </div>
)
