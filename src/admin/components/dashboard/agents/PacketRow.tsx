import { Fragment } from 'react'
import { formatSize, OUTSIDE, packetLabel, packetSource, skillNames } from '../../../../lib/packetView'
import { formatClock, formatDayAndTime, formatTokens } from './format'
import { PacketMark } from './PacketMark'
import type { IPacketRowProps } from './props'

// A long path may break after each slash.
const breakable = (path: string) =>
    path.split('/').map((part, index) => (
        <Fragment key={index}>
            {index > 0 && (
                <>
                    /<wbr />
                </>
            )}
            {part}
        </Fragment>
    ))

const Details = ({ row, now, jobTitle, onOpenJob }: IPacketRowProps) => {
    const { packet } = row
    const isReceived = packet.direction === 'in'
    const day = formatDayAndTime(packet.at, now).split(',')[0]

    return (
        <dl className="ai-details">
            <dt>{isReceived ? 'From' : 'To'}</dt>
            <dd>{packetSource(packet)}</dd>
            {packet.name && packet.name !== OUTSIDE && (
                <>
                    <dt>Name</dt>
                    <dd>{packet.kind === 'skill' ? skillNames(packet.name).join(', ') : breakable(packet.name)}</dd>
                </>
            )}
            <dt>Size</dt>
            <dd>{formatSize(packet.size)}</dd>
            {isReceived && packet.tokens !== undefined && (
                <>
                    <dt>Tokens</dt>
                    <dd>About {formatTokens(packet.tokens)}</dd>
                </>
            )}
            <dt>Time</dt>
            <dd>
                {day}, {formatClock(new Date(packet.at))}
            </dd>
            {onOpenJob && (
                <>
                    <dt>Job</dt>
                    <dd>
                        <button type="button" onClick={() => onOpenJob(row)}>
                            {jobTitle}
                        </button>
                    </dd>
                </>
            )}
        </dl>
    )
}

export const PacketRow = (props: IPacketRowProps) => {
    const { row, isOpen, isNew, onToggle } = props
    const { packet } = row
    const { main, folder, kind } = packetLabel(packet)

    return (
        <li className={isNew ? 'in' : undefined}>
            <button
                type="button"
                className={`ai-line${isNew ? ' new' : ''}`}
                aria-expanded={isOpen}
                data-open={`packet:${row.key}`}
                data-row={row.key}
                onClick={() => onToggle(row.key)}
            >
                <PacketMark direction={packet.direction} />
                <span className="ai-line-name">
                    <b>{main}</b>
                    {folder && <span>{folder}</span>}
                </span>{' '}
                <span className="ai-line-size">{formatSize(packet.size)}</span>{' '}
                <span className="ai-line-kind">
                    {packet.direction === 'in' ? 'Received' : 'Sent'}
                    {kind && `, ${kind}`}
                    {isNew && <em>New</em>}
                </span>{' '}
                <span className="ai-line-time">{formatClock(new Date(packet.at))}</span>
            </button>
            {isOpen && <Details {...props} />}
        </li>
    )
}
