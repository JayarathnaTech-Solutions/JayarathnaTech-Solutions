import type { ReactNode } from 'react'
import { adminCardClass, adminLabelClass } from '../../../lib/ui'

interface IColumn {
    label: string
    align?: 'right'
}

interface BillingTableProps {
    label: string
    columns: IColumn[]
    /** Shown in place of the table when there are no rows. */
    emptyText: string
    isEmpty: boolean
    children: ReactNode
}

export const cellClass = 'px-4 py-3'

export const BillingTable = ({ label, columns, emptyText, isEmpty, children }: BillingTableProps) => (
    <div className={`${adminCardClass} relative overflow-x-auto`}>
        {isEmpty ? (
            <p className="px-4 py-12 text-center text-sm text-admin-body">{emptyText}</p>
        ) : (
            <table aria-label={label} className="w-full text-left text-sm text-admin-body">
                <thead>
                    <tr>
                        {columns.map((column) => (
                            <th
                                key={column.label}
                                scope="col"
                                className={`${cellClass} ${adminLabelClass} ${column.align === 'right' ? 'text-right' : ''}`}
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>{children}</tbody>
            </table>
        )}
    </div>
)

export const BillingRow = ({ children }: { children: ReactNode }) => (
    <tr className="border-t border-admin-line transition-colors duration-200 hover:bg-admin-raised/50">{children}</tr>
)

export const BillingLoading = () => (
    <div role="status" aria-label="Loading" className={`${adminCardClass} h-72 animate-pulse`} />
)

export const BillingError = () => (
    <p
        role="alert"
        className="rounded-xl border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger"
    >
        Couldn’t load your accounts. Check your connection and refresh the page.
    </p>
)
