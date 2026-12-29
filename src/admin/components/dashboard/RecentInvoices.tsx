import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { filterTransactions, formatMoney, totalsByCurrency } from '../../../lib/dashboardMetrics'
import { formatDay, invoiceStatusLabels } from '../../../lib/invoices'
import { adminCardClass } from '../../../lib/ui'
import { cardTitleClass, colorsClass, noteClass, paintedClass } from './styles'
import type { InvoiceStatus, ITransaction } from '../../../types'

interface ITickProps {
    label: string
    checked: boolean
    onChange: () => void
}

interface IInvoiceRowProps {
    transaction: ITransaction
    selected: boolean
    onToggle: () => void
}

const RECENT_COUNT = 8

const headClass = `px-3 py-2.5 font-medium max-lg:px-2 ${noteClass}`
const cellClass = 'px-3 py-3 max-lg:px-2'

const statusDots: Record<InvoiceStatus, string> = {
    paid: 'bg-admin-success',
    due: 'bg-admin-warning',
    partially_paid: 'bg-admin-warning',
    overdue: 'bg-admin-danger',
    void: 'bg-admin-label',
}

const Status = ({ status }: { status: InvoiceStatus }) => (
    <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
            status === 'overdue' ? 'text-admin-danger' : 'text-admin-body'
        }`}
    >
        <span aria-hidden="true" className={`size-1.5 rounded-full ${statusDots[status]} ${paintedClass}`} />
        {invoiceStatusLabels[status]}
    </span>
)

const Tick = ({ label, checked, onChange }: ITickProps) => (
    <label className="flex size-11 cursor-pointer items-center justify-center lg:size-9">
        <input
            type="checkbox"
            checked={checked}
            onChange={onChange}
            aria-label={label}
            className="size-4 cursor-pointer accent-admin-accent"
        />
    </label>
)

const InvoiceRow = ({ transaction, selected, onToggle }: IInvoiceRowProps) => (
    <tr className={`border-t border-admin-line hover:bg-admin-raised/50 ${colorsClass}`}>
        <td className="px-0.5">
            <Tick label={`Select ${transaction.reference}`} checked={selected} onChange={onToggle} />
        </td>
        <td className={`${cellClass} whitespace-nowrap max-lg:hidden`}>{transaction.reference}</td>
        <td className={`${cellClass} max-w-48`}>
            <p className="truncate font-medium text-white" title={transaction.customer}>
                {transaction.customer}
            </p>
            <p className={`${noteClass} lg:hidden`}>{transaction.reference}</p>
            <p className={`${noteClass} lg:hidden`}>{formatDay(transaction.date)}</p>
        </td>
        <td className={`${cellClass} max-w-56 truncate max-xl:hidden`} title={transaction.summary}>
            {transaction.summary}
        </td>
        <td className={`${cellClass} max-lg:hidden`}>
            <Status status={transaction.status} />
        </td>
        <td className={`${cellClass} whitespace-nowrap max-lg:hidden`}>{formatDay(transaction.date)}</td>
        <td className={`${cellClass} text-right`}>
            <p className="font-semibold wrap-anywhere text-white tabular-nums">
                {formatMoney(transaction.amount, transaction.currency)}
            </p>
            <div className="lg:hidden">
                <Status status={transaction.status} />
            </div>
        </td>
        <td className="px-0.5">
            <Link
                to={`/admin/invoices?search=${transaction.reference}`}
                aria-label={`Open ${transaction.reference}`}
                title="Open invoice"
                className={`flex size-11 items-center justify-center rounded-lg text-admin-body hover:bg-admin-line-strong hover:text-white lg:size-9 ${colorsClass}`}
            >
                <ChevronRight size={16} aria-hidden="true" />
            </Link>
        </td>
    </tr>
)

export const RecentInvoices = ({ transactions }: { transactions: ITransaction[] }) => {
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
        <section aria-labelledby="invoices-title" className={`${adminCardClass} relative min-w-0`}>
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="shrink-0">
                    <h3 id="invoices-title" className={cardTitleClass}>
                        Recent invoices
                    </h3>
                    {transactions.length > 0 && (
                        <p aria-live="polite" className={noteClass}>
                            {summary}
                        </p>
                    )}
                </div>
                <div className="flex min-w-0 gap-2">
                    <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
                        <Search
                            size={14}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-admin-label"
                        />
                        <input
                            type="search"
                            aria-label="Search invoices"
                            placeholder="Search invoices"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className={`min-h-11 w-full rounded-lg border border-admin-label bg-admin-raised pr-2 pl-8 text-base text-white placeholder:text-admin-label focus:border-admin-accent sm:text-sm lg:min-h-9 ${colorsClass}`}
                        />
                    </div>
                    <Link
                        to="/admin/invoices?new=1"
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-admin-accent-fill px-3 text-sm font-semibold whitespace-nowrap text-white hover:bg-admin-accent-fill-hover lg:min-h-9 ${colorsClass}`}
                    >
                        <Plus size={16} aria-hidden="true" />
                        New invoice
                    </Link>
                </div>
            </div>

            {visible.length === 0 ? (
                <p className="border-t border-admin-line px-4 py-10 text-center text-sm text-admin-body">
                    {isSearching ? 'No invoices match your search.' : 'No invoices yet.'}
                </p>
            ) : (
                <div className="relative overflow-x-auto">
                    <table className="w-full text-left text-sm text-admin-body max-lg:table-fixed">
                        <thead>
                            <tr className="border-t border-admin-line">
                                <th scope="col" className="w-12 px-0.5">
                                    <Tick
                                        label="Select all invoices"
                                        checked={allSelected}
                                        onChange={() => setSelectedIds(new Set(allSelected ? [] : visible.map(({ id }) => id)))}
                                    />
                                </th>
                                <th scope="col" className={`${headClass} max-lg:hidden`}>Invoice</th>
                                <th scope="col" className={headClass}>Customer</th>
                                <th scope="col" className={`${headClass} max-xl:hidden`}>For</th>
                                <th scope="col" className={`${headClass} max-lg:hidden`}>Status</th>
                                <th scope="col" className={`${headClass} max-lg:hidden`}>Date</th>
                                <th scope="col" className={`${headClass} text-right max-lg:w-30`}>Total</th>
                                <th scope="col" className="w-12 px-0.5">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((transaction) => (
                                <InvoiceRow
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
