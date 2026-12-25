import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Ban, Copy, Download, HandCoins, Plus, Search } from 'lucide-react'
import { voidInvoice } from '../../lib/billing'
import { exportInvoicePdf } from '../../lib/billingPdf'
import { formatMoney, totalsByCurrency } from '../../lib/dashboardMetrics'
import { formatDay, invoiceBalance, invoiceStatus, toDay } from '../../lib/invoices'
import { adminIconButtonClass, adminPrimaryButtonClass } from '../../lib/ui'
import { useBilling } from '../../lib/useBilling'
import { SlidePanel } from '../../components/SlidePanel'
import { canChangeAccounts } from '../adminNav'
import { useAuth } from '../AuthContext'
import { BillingError, BillingLoading, BillingRow, BillingTable, cellClass } from '../components/billing/BillingTable'
import { InvoiceForm } from '../components/billing/InvoiceForm'
import { PaymentForm } from '../components/billing/PaymentForm'
import { StatusPill } from '../components/billing/StatusPill'
import { VoidForm } from '../components/billing/VoidForm'
import type { IInvoice, InvoiceStatus } from '../../types'

type Filter = 'due' | 'overdue' | 'paid' | 'void' | 'all'

type Panel = { kind: 'new'; copyOf: IInvoice | null; quoteId: string | null } | { kind: 'pay' | 'void'; invoice: IInvoice }

interface InvoiceRowProps {
    invoice: IInvoice
    status: InvoiceStatus
    canChange: boolean
    onOpen: (panel: Panel) => void
}

const UNPAID: InvoiceStatus[] = ['due', 'partially_paid', 'overdue']

// The page opens on what is still owed. A paid invoice is done, so it is listed
// under Receipts; its tab here is for voiding or copying it.
const filters: { value: Filter; label: string; statuses: InvoiceStatus[] }[] = [
    { value: 'due', label: 'Unpaid', statuses: UNPAID },
    { value: 'overdue', label: 'Overdue', statuses: ['overdue'] },
    { value: 'paid', label: 'Paid', statuses: ['paid'] },
    { value: 'void', label: 'Void', statuses: ['void'] },
    { value: 'all', label: 'All', statuses: [...UNPAID, 'paid', 'void'] },
]

const columns = [
    { label: 'Number' },
    { label: 'Customer' },
    { label: 'Invoice date' },
    { label: 'Due date' },
    { label: 'Status' },
    { label: 'Total', align: 'right' },
    { label: 'Balance', align: 'right' },
    { label: 'Actions', align: 'right' },
] as const

const panelTitle = (panel: Panel | null) => {
    if (!panel) return ''
    if (panel.kind === 'new') return panel.copyOf ? `Copy of ${panel.copyOf.number}` : 'New invoice'
    return panel.kind === 'pay' ? 'Record payment' : `Void ${panel.invoice.number}`
}

const emptyText = (invoiceCount: number, filter: Filter, term: string) => {
    if (invoiceCount === 0) return 'No invoices yet.'
    return filter === 'due' && term === '' ? 'Every invoice is paid. See Receipts.' : 'No invoices match.'
}

const InvoiceRow = ({ invoice, status, canChange, onOpen }: InvoiceRowProps) => (
    <BillingRow>
        <td className={`${cellClass} font-medium whitespace-nowrap text-white`}>{invoice.number}</td>
        <td className={`${cellClass} max-w-52 truncate text-white`}>
            {invoice.billTo.name || 'Unknown customer'}
            {invoice.billTo.company && <span className="block truncate text-xs text-admin-body">{invoice.billTo.company}</span>}
        </td>
        <td className={`${cellClass} whitespace-nowrap`}>{formatDay(invoice.issueDate)}</td>
        <td className={`${cellClass} whitespace-nowrap`}>{invoice.dueDate ? formatDay(invoice.dueDate) : '—'}</td>
        <td className={cellClass}>
            <StatusPill status={status} />
        </td>
        <td className={`${cellClass} text-right whitespace-nowrap tabular-nums`}>
            {formatMoney(invoice.total, invoice.currency)}
        </td>
        <td className={`${cellClass} text-right font-medium whitespace-nowrap text-white tabular-nums`}>
            {formatMoney(invoiceBalance(invoice), invoice.currency)}
        </td>
        <td className={`${cellClass} text-right whitespace-nowrap`}>
            {canChange && (
                <button
                    type="button"
                    aria-label={`Record payment for ${invoice.number}`}
                    title="Record payment"
                    disabled={!UNPAID.includes(status)}
                    onClick={() => onOpen({ kind: 'pay', invoice })}
                    className={adminIconButtonClass}
                >
                    <HandCoins size={16} aria-hidden="true" />
                </button>
            )}
            <button
                type="button"
                aria-label={`Download ${invoice.number}`}
                title="Download PDF"
                onClick={() => void exportInvoicePdf(invoice)}
                className={adminIconButtonClass}
            >
                <Download size={16} aria-hidden="true" />
            </button>
            {canChange && (
                <>
                    <button
                        type="button"
                        aria-label={`Copy ${invoice.number} to a new invoice`}
                        title="Copy to a new invoice"
                        onClick={() => onOpen({ kind: 'new', copyOf: invoice, quoteId: null })}
                        className={adminIconButtonClass}
                    >
                        <Copy size={16} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        aria-label={`Void ${invoice.number}`}
                        title="Void"
                        disabled={status === 'void'}
                        onClick={() => onOpen({ kind: 'void', invoice })}
                        className={adminIconButtonClass}
                    >
                        <Ban size={16} aria-hidden="true" />
                    </button>
                </>
            )}
        </td>
    </BillingRow>
)

export const AdminInvoices = () => {
    const { staff } = useAuth()
    const canChange = canChangeAccounts(staff.role)
    const { billing, error, reload } = useBilling()
    const [searchParams, setSearchParams] = useSearchParams()
    const [search, setSearch] = useState(searchParams.get('search') ?? '')
    // The dashboard links here with `?new=1` and a quote's Convert button with `?quote=<id>`.
    const [panel, setPanel] = useState<Panel | null>(() =>
        canChange && (searchParams.has('new') || searchParams.has('quote'))
            ? { kind: 'new', copyOf: null, quoteId: searchParams.get('quote') }
            : null,
    )
    const [savedMessage, setSavedMessage] = useState('')

    const today = toDay(new Date())
    // A link to one invoice has to find it whatever its status is.
    const chosenStatus = searchParams.get('status') ?? (searchParams.has('search') ? 'all' : null)
    const filter = filters.find((option) => option.value === chosenStatus) ?? filters[0]
    const invoices = (billing?.invoices ?? []).map((invoice) => ({ invoice, status: invoiceStatus(invoice, today) }))
    const term = search.trim().toLowerCase()
    const visible = invoices.filter(
        ({ invoice, status }) =>
            filter.statuses.includes(status) &&
            [invoice.number, invoice.billTo.name, invoice.billTo.company].some((text) => text.toLowerCase().includes(term)),
    )
    const owed = totalsByCurrency(
        invoices
            .filter(({ status }) => UNPAID.includes(status))
            .map(({ invoice }) => ({ currency: invoice.currency, amount: invoiceBalance(invoice) })),
    )

    const finish = (message: string) => {
        setPanel(null)
        setSavedMessage(message)
        void reload()
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-white">Invoices</h1>
                    <p className="mt-1 text-sm text-admin-body">
                        {owed.length === 0
                            ? 'Nothing is owed to you.'
                            : `${owed.map(({ amount, currency }) => formatMoney(amount, currency)).join(' + ')} still owed to you`}
                    </p>
                </div>
                {canChange && (
                    <button type="button" onClick={() => setPanel({ kind: 'new', copyOf: null, quoteId: null })} className={adminPrimaryButtonClass}>
                        <Plus size={16} aria-hidden="true" />
                        New invoice
                    </button>
                )}
            </div>

            <p role="status" className={savedMessage ? 'text-sm text-admin-success' : 'sr-only'}>
                {savedMessage}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
                    {filters.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={option.value === filter.value}
                            onClick={() => setSearchParams({ status: option.value }, { replace: true })}
                            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200 ${
                                option.value === filter.value
                                    ? 'bg-admin-accent/15 text-admin-accent-light'
                                    : 'text-admin-body hover:bg-admin-raised hover:text-white'
                            }`}
                        >
                            {option.label}{' '}
                            <span className="tabular-nums">
                                {invoices.filter(({ status }) => option.statuses.includes(status)).length}
                            </span>
                        </button>
                    ))}
                </div>
                <div className="relative w-full sm:w-64">
                    <Search
                        size={14}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-admin-label"
                    />
                    <input
                        type="search"
                        aria-label="Search invoices"
                        placeholder="Search number or customer"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="h-9 w-full rounded-lg border border-admin-line-strong bg-admin-raised pr-2 pl-8 text-sm text-white placeholder:text-admin-label focus:border-admin-accent focus:outline-none"
                    />
                </div>
            </div>

            {error && <BillingError />}
            {!error && !billing && <BillingLoading />}
            {billing && (
                <BillingTable
                    label="Invoices"
                    columns={[...columns]}
                    isEmpty={visible.length === 0}
                    emptyText={emptyText(invoices.length, filter.value, term)}
                >
                    {visible.map(({ invoice, status }) => (
                        <InvoiceRow
                            key={invoice.id}
                            invoice={invoice}
                            status={status}
                            canChange={canChange}
                            onOpen={setPanel}
                        />
                    ))}
                </BillingTable>
            )}

            <SlidePanel open={panel !== null} title={panelTitle(panel)} onClose={() => setPanel(null)}>
                {panel?.kind === 'new' && (
                    <InvoiceForm
                        copyOf={panel.copyOf}
                        startQuoteId={panel.quoteId}
                        invoices={billing?.invoices ?? []}
                        staffEmail={staff.email}
                        onSaved={(number) => finish(`${number} is issued.`)}
                        onCancel={() => setPanel(null)}
                    />
                )}
                {panel?.kind === 'pay' && (
                    <PaymentForm
                        invoice={panel.invoice}
                        staffEmail={staff.email}
                        onSaved={(number) => finish(`Payment saved. The receipt is ${number}, under Receipts.`)}
                        onCancel={() => setPanel(null)}
                    />
                )}
                {panel?.kind === 'void' && (
                    <VoidForm
                        number={panel.invoice.number}
                        effect="Nothing will be owed on this invoice, and it leaves your sales reports."
                        onVoid={async (reason) => {
                            await voidInvoice(panel.invoice, reason, staff.email)
                            finish(`${panel.invoice.number} is void.`)
                        }}
                        onCancel={() => setPanel(null)}
                    />
                )}
            </SlidePanel>
        </div>
    )
}
