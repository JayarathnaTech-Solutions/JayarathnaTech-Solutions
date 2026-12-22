import { useState } from 'react'
import { Link } from 'react-router'
import { MoreHorizontal, Plus, Search } from 'lucide-react'
import { filterTransactions, formatMoney, totalsByCurrency } from '../../../lib/dashboardMetrics'
import { formatDate } from '../../../lib/format'
import { adminCardClass, adminLabelClass } from '../../../lib/ui'
import { PaymentStatusPill } from './PaymentStatusPill'
import type { InvoiceType, ITransaction } from '../../../types'

const RECENT_COUNT = 8

const typeLabels: Record<InvoiceType, string> = { advance: 'Advance', final: 'Final' }

const columns = ['ID', 'Customer', 'Project', 'Status', 'Type', 'Date', 'Total']

const checkboxClass = 'size-3.5 cursor-pointer accent-admin-accent align-middle'

interface TransactionRowProps {
    transaction: ITransaction
    selected: boolean
    onToggle: () => void
}

const TransactionRow = ({ transaction, selected, onToggle }: TransactionRowProps) => (
    <tr className="border-t border-admin-line transition-colors duration-200 hover:bg-admin-raised/50">
        <td className="py-3 pr-2 pl-4">
            <input
                type="checkbox"
                checked={selected}
                onChange={onToggle}
                aria-label={`Select ${transaction.reference}`}
                className={checkboxClass}
            />
        </td>
        <td className="px-3 py-3 font-medium whitespace-nowrap">#{transaction.reference}</td>
        <td className="max-w-48 truncate px-3 py-3 font-medium text-white">{transaction.customer}</td>
        <td className="max-w-56 truncate px-3 py-3">{transaction.project}</td>
        <td className="px-3 py-3">
            <PaymentStatusPill status={transaction.status} />
        </td>
        <td className="px-3 py-3">{typeLabels[transaction.type]}</td>
        <td className="px-3 py-3 whitespace-nowrap">{formatDate(transaction.date)}</td>
        <td className="px-3 py-3 text-right font-medium whitespace-nowrap text-white tabular-nums">
            {formatMoney(transaction.amount, transaction.currency)}
        </td>
        <td className="py-3 pr-4 pl-2 text-right">
            {transaction.engagementId && (
                <Link
                    to={`/admin/engagements/${transaction.engagementId}`}
                    aria-label={`Open ${transaction.project}`}
                    title="Open engagement"
                    className="inline-flex size-7 items-center justify-center rounded-lg text-admin-body transition-colors duration-200 hover:bg-admin-line-strong hover:text-white"
                >
                    <MoreHorizontal size={16} aria-hidden="true" />
                </Link>
            )}
        </td>
    </tr>
)

export const TransactionsTable = ({ transactions }: { transactions: ITransaction[] }) => {
    const [search, setSearch] = useState('')
    const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())

    const isSearching = search.trim() !== ''
    const visible = isSearching ? filterTransactions(transactions, search) : transactions.slice(0, RECENT_COUNT)
    // Only what is on screen counts: a ticked row hidden by a search must not
    // stay in a total nobody can see it in.
    const selected = visible.filter((transaction) => selectedIds.has(transaction.id))
    const allSelected = visible.length > 0 && selected.length === visible.length

    const toggle = (id: string) =>
        setSelectedIds((previous) => {
            const next = new Set(previous)
            if (!next.delete(id)) next.add(id)
            return next
        })

    const summary =
        selected.length > 0
            ? `${selected.length} selected, ${totalsByCurrency(selected)
                  .map(({ amount, currency }) => formatMoney(amount, currency))
                  .join(' + ')}`
            : `Showing ${visible.length} of ${transactions.length}`

    return (
        <section aria-labelledby="transactions-title" className={adminCardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                    <h2 id="transactions-title" className="text-base font-semibold text-white">
                        Recent transactions
                    </h2>
                    {transactions.length > 0 && (
                        <p aria-live="polite" className="mt-0.5 text-xs text-admin-body">
                            {summary}
                        </p>
                    )}
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                    <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                        <Search
                            size={14}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-admin-label"
                        />
                        <input
                            type="search"
                            aria-label="Search transactions"
                            placeholder="Search transactions"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="h-8 w-full rounded-lg border border-admin-line-strong bg-admin-raised pr-2 pl-8 text-xs text-white transition-colors duration-200 placeholder:text-admin-label focus:border-admin-accent focus:outline-none"
                        />
                    </div>
                    <Link
                        to="/admin/engagements"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-admin-accent px-3 text-xs font-semibold whitespace-nowrap text-admin-bg transition-colors duration-200 ease-in-out hover:bg-admin-accent-light"
                    >
                        <Plus size={14} aria-hidden="true" />
                        New engagement
                    </Link>
                </div>
            </div>

            {visible.length === 0 ? (
                <p className="border-t border-admin-line px-4 py-10 text-center text-sm text-admin-body">
                    {isSearching ? 'No transactions match your search.' : 'No transactions yet.'}
                </p>
            ) : (
                <div className="relative overflow-x-auto">
                    <table className="w-full text-left text-sm text-admin-body">
                        <thead>
                            <tr className="border-t border-admin-line">
                                <th scope="col" className="py-2.5 pr-2 pl-4">
                                    <input
                                        type="checkbox"
                                        checked={allSelected}
                                        onChange={() =>
                                            setSelectedIds(new Set(allSelected ? [] : visible.map(({ id }) => id)))
                                        }
                                        aria-label="Select all transactions"
                                        className={checkboxClass}
                                    />
                                </th>
                                {columns.map((column) => (
                                    <th
                                        key={column}
                                        scope="col"
                                        className={`px-3 py-2.5 ${adminLabelClass} ${column === 'Total' ? 'text-right' : ''}`}
                                    >
                                        {column}
                                    </th>
                                ))}
                                <th scope="col" className="py-2.5 pr-4 pl-2">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((transaction) => (
                                <TransactionRow
                                    key={transaction.id}
                                    transaction={transaction}
                                    selected={selectedIds.has(transaction.id)}
                                    onToggle={() => toggle(transaction.id)}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    )
}
