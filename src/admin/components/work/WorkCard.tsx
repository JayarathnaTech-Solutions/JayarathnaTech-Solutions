import { Pencil, Trash2 } from 'lucide-react'
import { formatDay } from '../../../lib/invoices'
import { adminCardClass, adminIconButtonClass, adminSecondaryButtonClass } from '../../../lib/ui'
import { canAssignWork, canDeleteWork, canEditWork, workMoves } from '../../../lib/workFlow'
import { kindLabels, severityLabels, statusLabel } from './workLabels'
import type { IWorkCardProps } from '../../../types'

const chipClass = 'rounded-full border border-admin-line-strong bg-admin-raised px-2 py-0.5 text-xs text-admin-body'

export const WorkCard = ({ item, staff, busy, onMove, onEdit, onDelete }: IWorkCardProps) => {
    // Whoever hands out work can still do so after the content is locked.
    const canOpenForm = canEditWork(item, staff) || (canAssignWork(staff.role) && item.status !== 'done')

    return (
        <article aria-label={item.title} className={`${adminCardClass} space-y-3 p-4`}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                    <h2 className="font-semibold break-words text-white">{item.title}</h2>
                    <div className="flex flex-wrap gap-1.5">
                        <span className={chipClass}>{kindLabels[item.kind]}</span>
                        <span className="rounded-full bg-admin-accent/15 px-2 py-0.5 text-xs text-admin-accent-light">
                            {statusLabel(item)}
                        </span>
                        {item.severity && (
                            <span className={`${chipClass} ${item.severity === 'blocker' ? 'text-admin-danger' : ''}`}>
                                {severityLabels[item.severity]}
                            </span>
                        )}
                        {item.project && <span className={`${chipClass} max-w-full truncate`}>{item.project}</span>}
                    </div>
                </div>
                <div className="flex shrink-0">
                    {canOpenForm && (
                        <button type="button" onClick={onEdit} aria-label={`Edit ${item.title}`} title="Edit" className={adminIconButtonClass}>
                            <Pencil size={16} aria-hidden="true" />
                        </button>
                    )}
                    {canDeleteWork(staff.role) && (
                        <button
                            type="button"
                            onClick={onDelete}
                            disabled={busy}
                            aria-label={`Delete ${item.title}`}
                            title="Delete"
                            className={adminIconButtonClass}
                        >
                            <Trash2 size={16} aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>

            {item.details && <p className="text-sm break-words whitespace-pre-wrap text-admin-body">{item.details}</p>}
            {item.version && <p className="text-sm text-admin-body">Version {item.version}</p>}
            {item.rollback && <p className="text-sm break-words whitespace-pre-wrap text-admin-body">How to go back: {item.rollback}</p>}
            {item.releasedOn && <p className="text-sm text-admin-success">Live since {formatDay(item.releasedOn)}</p>}
            {item.link.startsWith('https://') && (
                <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-sm text-admin-accent-light hover:text-white"
                >
                    Open link
                </a>
            )}
            {item.note && (
                <p className="rounded-lg border border-admin-warning/20 bg-admin-warning/10 px-3 py-2 text-sm break-words whitespace-pre-wrap text-admin-warning">
                    {item.note}
                </p>
            )}

            <p className="text-xs break-words text-admin-label">
                {item.assignee ? `For ${item.assigneeName || item.assignee}` : 'Nobody has it'} · Added by{' '}
                {item.createdByName || item.createdBy}
            </p>

            <div className="flex flex-wrap gap-2">
                {workMoves(item, staff).map((move) => (
                    <button
                        key={move.label}
                        type="button"
                        disabled={busy}
                        onClick={() => onMove(move)}
                        className={adminSecondaryButtonClass}
                    >
                        {move.label}
                    </button>
                ))}
            </div>
        </article>
    )
}
