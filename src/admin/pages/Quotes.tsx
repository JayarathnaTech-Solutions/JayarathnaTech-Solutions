import { Fragment, useState } from 'react'
import { Link } from 'react-router'
import { addDoc, collection, doc, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { quoteFromDoc } from '../../lib/firestore'
import { useFirestoreCollection } from '../../lib/useFirestoreCollection'
import { useBankDetails } from '../../lib/useBankDetails'
import { listBankDetails } from '../../lib/bankDetails'
import { formatDate } from '../../lib/format'
import {
    calcBufferAmount,
    calcGrandTotal,
    calcPaymentInstallments,
    calcProfitAmount,
    calcQuoteTotal,
    defaultIncludeBankDetails,
    defaultSplitPayment,
    formatCurrency,
    lineItemTotal,
} from '../../lib/quote'
import { canChangeAccounts, canChangeQuotes } from '../adminNav'
import { useAuth } from '../AuthContext'
import { SlidePanel } from '../../components/SlidePanel'
import { StatusBadge } from '../../components/StatusBadge'
import { inputClass } from '../../lib/ui'
import { Skeleton } from '../../components/Skeleton'
import type { BankDetails, Quote, QuoteCurrency, QuoteLineItem, QuoteStatus } from '../../types'

const filterTabs: { value: QuoteStatus | 'all'; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'draft', label: 'Draft' },
    { value: 'sent', label: 'Sent' },
    { value: 'accepted', label: 'Accepted' },
    { value: 'rejected', label: 'Rejected' },
]

function useQuotes(filter: QuoteStatus | 'all') {
    const { data: quotes, reload } = useFirestoreCollection(
        () =>
            filter === 'all'
                ? query(collection(db, 'quotes'), orderBy('createdAt', 'desc'))
                : query(collection(db, 'quotes'), where('status', '==', filter), orderBy('createdAt', 'desc')),
        quoteFromDoc,
        [filter],
    )

    return { quotes, reload }
}

function LineItemsEditor({
    items,
    currency,
    readOnly,
    onChange,
}: {
    items: QuoteLineItem[]
    currency: QuoteCurrency
    readOnly: boolean
    onChange: (items: QuoteLineItem[]) => void
}) {
    function updateItem(index: number, patch: Partial<QuoteLineItem>) {
        onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
    }

    function removeItem(index: number) {
        onChange(items.filter((_, i) => i !== index))
    }

    function addItem() {
        onChange([...items, { description: '', quantity: 1, unitPrice: 0 }])
    }

    return (
        <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-600">Line Items</label>
            <div className="space-y-3">
                {items.map((item, index) => (
                    <div key={index} className="grid grid-cols-[1fr_4rem_5rem_5rem_1.5rem] items-start gap-2">
                        <input
                            type="text"
                            placeholder="Description"
                            value={item.description}
                            onChange={(event) => updateItem(index, { description: event.target.value })}
                            className={`min-w-0 ${inputClass}`}
                        />
                        <input
                            type="number"
                            min={0}
                            placeholder="Qty"
                            value={item.quantity}
                            onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })}
                            className={`min-w-0 ${inputClass}`}
                        />
                        <input
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="Price"
                            value={item.unitPrice}
                            onChange={(event) => updateItem(index, { unitPrice: Number(event.target.value) })}
                            className={`min-w-0 ${inputClass}`}
                        />
                        <span className="pt-2.5 text-right text-sm text-slate-500">
                            {formatCurrency(lineItemTotal(item), currency)}
                        </span>
                        {!readOnly && (
                            <button
                                type="button"
                                onClick={() => removeItem(index)}
                                aria-label="Remove line item"
                                className="mt-2 justify-self-end text-slate-500 hover:text-red-600"
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6 6 18" />
                                </svg>
                            </button>
                        )}
                    </div>
                ))}
            </div>
            {!readOnly && (
                <button type="button" onClick={addItem} className="mt-3 text-sm font-medium text-blue-600 hover:text-blue-500">
                    + Add Line Item
                </button>
            )}
        </div>
    )
}

const bankDetailsHint = (bankDetails: BankDetails | null | undefined) => {
    if (bankDetails === undefined) return 'Loading the bank account from Settings…'
    if (bankDetails === null) return 'No bank account set up yet — an admin can add one in Settings.'
    return 'Prints the account currently saved in Settings.'
}

function QuoteForm({
    quote,
    readOnly,
    onSaved,
    onClose,
}: {
    quote: Quote | null
    readOnly: boolean
    onSaved: () => void
    onClose: () => void
}) {
    const [clientName, setClientName] = useState(quote?.clientName ?? '')
    const [clientEmail, setClientEmail] = useState(quote?.clientEmail ?? '')
    const [status, setStatus] = useState<QuoteStatus>(quote?.status ?? 'draft')
    const [currency, setCurrency] = useState<QuoteCurrency>(quote?.currency ?? 'LKR')
    const [bufferPercent, setBufferPercent] = useState(quote?.bufferPercent ?? 0)
    const [profitPercent, setProfitPercent] = useState(quote?.profitPercent ?? 0)
    const [splitPayment, setSplitPayment] = useState(quote?.splitPayment ?? defaultSplitPayment)
    const [includeBankDetails, setIncludeBankDetails] = useState(quote?.includeBankDetails ?? defaultIncludeBankDetails)
    // Read live from Settings each time the form opens and never copied onto
    // the quote, so a changed bank account shows on every PDF exported after.
    const bankDetails = useBankDetails()
    const [lineItems, setLineItems] = useState<QuoteLineItem[]>(
        quote?.lineItems && quote.lineItems.length > 0 ? quote.lineItems : [{ description: '', quantity: 1, unitPrice: 0 }],
    )
    const [customerRequirements, setCustomerRequirements] = useState(quote?.customerRequirements ?? '')
    const [beautifying, setBeautifying] = useState(false)
    const [beautifyError, setBeautifyError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [exporting, setExporting] = useState(false)
    const [error, setError] = useState(false)

    async function handleBeautify() {
        if (!customerRequirements.trim()) return
        setBeautifying(true)
        setBeautifyError(null)
        try {
            const response = await fetch('/api/quoteAi', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ notes: customerRequirements }),
            })
            const data = (await response.json()) as { result?: string; error?: string }
            if (!response.ok || !data.result) throw new Error(data.error ?? "Couldn't beautify the text — please try again.")
            setCustomerRequirements(data.result)
        } catch (err) {
            setBeautifyError(err instanceof Error ? err.message : "Couldn't beautify the text — please try again.")
        } finally {
            setBeautifying(false)
        }
    }

    const subtotal = calcQuoteTotal(lineItems)
    const bufferAmount = calcBufferAmount(subtotal, bufferPercent)
    const profitAmount = calcProfitAmount(subtotal, profitPercent)
    const total = calcGrandTotal(subtotal, bufferPercent, profitPercent)
    const paymentInstallments = calcPaymentInstallments(total, splitPayment)
    const bankDetailsOnPdf = includeBankDetails && bankDetails ? bankDetails : null

    async function handleExport() {
        setExporting(true)
        try {
            const { exportQuotePdf } = await import('../../lib/quotePdf')
            await exportQuotePdf({
                id: quote?.id ?? 'draft',
                clientName,
                clientEmail,
                lineItems,
                status,
                currency,
                bufferPercent,
                profitPercent,
                splitPayment,
                includeBankDetails,
                customerRequirements: customerRequirements.trim() || undefined,
                createdAt: quote?.createdAt ?? new Date().toISOString(),
            }, bankDetailsOnPdf)
        } finally {
            setExporting(false)
        }
    }

    async function handleSave() {
        setSaving(true)
        setError(false)
        const cleanedItems = lineItems.filter((item) => item.description.trim().length > 0)
        const data = {
            clientName: clientName.trim(),
            clientEmail: clientEmail.trim(),
            lineItems: cleanedItems,
            status,
            currency,
            bufferPercent,
            profitPercent,
            splitPayment,
            includeBankDetails,
            customerRequirements: customerRequirements.trim(),
        }

        try {
            if (quote) {
                await updateDoc(doc(db, 'quotes', quote.id), data)
            } else {
                await addDoc(collection(db, 'quotes'), { ...data, createdAt: serverTimestamp() })
            }
            onSaved()
        } catch {
            setError(true)
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="space-y-6">
            <fieldset disabled={readOnly} className="min-w-0 space-y-6">
                <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-slate-600">Client Information</h3>
                    <div>
                        <label htmlFor="clientName" className="mb-1.5 block text-sm font-medium text-slate-600">
                            Client Name
                        </label>
                        <input
                            id="clientName"
                            value={clientName}
                            onChange={(event) => setClientName(event.target.value)}
                            placeholder="FinCorp (Pvt) Ltd"
                            className={inputClass}
                        />
                    </div>
                    <div>
                        <label htmlFor="clientEmail" className="mb-1.5 block text-sm font-medium text-slate-600">
                            Email
                        </label>
                        <input
                            id="clientEmail"
                            type="email"
                            value={clientEmail}
                            onChange={(event) => setClientEmail(event.target.value)}
                            placeholder="finance@fincorp.com"
                            className={inputClass}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="status" className="mb-1.5 block text-sm font-medium text-slate-600">
                                Status
                            </label>
                            <select
                                id="status"
                                value={status}
                                onChange={(event) => setStatus(event.target.value as QuoteStatus)}
                                className={inputClass}
                            >
                                <option value="draft">Draft</option>
                                <option value="sent">Sent</option>
                                <option value="accepted">Accepted</option>
                                <option value="rejected">Rejected</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="currency" className="mb-1.5 block text-sm font-medium text-slate-600">
                                Currency
                            </label>
                            <select
                                id="currency"
                                value={currency}
                                onChange={(event) => setCurrency(event.target.value as QuoteCurrency)}
                                className={inputClass}
                            >
                                <option value="USD">USD</option>
                                <option value="LKR">LKR</option>
                            </select>
                        </div>
                    </div>
                </div>

                <div>
                    <div className="mb-1.5 flex items-center justify-between">
                        <label htmlFor="customerRequirements" className="text-sm font-medium text-slate-600">
                            Customer Requirements
                        </label>
                        {!readOnly && (
                            <button
                                type="button"
                                onClick={handleBeautify}
                                disabled={beautifying || !customerRequirements.trim()}
                                className="text-sm font-medium text-blue-600 hover:text-blue-500 disabled:cursor-not-allowed disabled:text-slate-400"
                            >
                                {beautifying ? 'Beautifying…' : 'Beautify with AI'}
                            </button>
                        )}
                    </div>
                    <textarea
                        id="customerRequirements"
                        rows={5}
                        value={customerRequirements}
                        onChange={(event) => setCustomerRequirements(event.target.value)}
                        placeholder="Paste the raw notes you collected from the customer, then click Beautify with AI to turn them into a clean summary."
                        className={inputClass}
                    />
                    {beautifyError && <p className="mt-1.5 text-sm text-red-600">{beautifyError}</p>}
                </div>

                <LineItemsEditor items={lineItems} currency={currency} readOnly={readOnly} onChange={setLineItems} />

                <div>
                    <p className="mb-1.5 text-sm font-medium text-slate-600">
                        Internal Margin{' '}
                        <span className="font-normal text-slate-500">(rolled into the total, never shown to the client)</span>
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="bufferPercent" className="mb-1.5 block text-xs text-slate-500">
                                Buffer / Contingency %
                            </label>
                            <input
                                id="bufferPercent"
                                type="number"
                                min={0}
                                step="0.5"
                                value={bufferPercent}
                                onChange={(event) => setBufferPercent(Number(event.target.value))}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label htmlFor="profitPercent" className="mb-1.5 block text-xs text-slate-500">
                                Profit Margin %
                            </label>
                            <input
                                id="profitPercent"
                                type="number"
                                min={0}
                                step="0.5"
                                value={profitPercent}
                                onChange={(event) => setProfitPercent(Number(event.target.value))}
                                className={inputClass}
                            />
                        </div>
                    </div>
                </div>

                {/* The whole card is the label so the switch has a large tap target;
                    aria-labelledby keeps its accessible name to the short title. */}
                <label
                    htmlFor="splitPayment"
                    className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 p-4 transition-colors hover:border-slate-300"
                >
                    <span>
                        <span id="splitPaymentLabel" className="block text-sm font-medium text-slate-600">
                            Split payment 50/50
                        </span>
                        <span id="splitPaymentHint" className="mt-0.5 block text-xs text-slate-500">
                            {splitPayment
                                ? 'Deposit due at project start, balance on completion.'
                                : 'The client pays the grand total in a single payment.'}
                        </span>
                    </span>
                    <span className="relative mt-0.5 inline-flex shrink-0">
                        <input
                            id="splitPayment"
                            type="checkbox"
                            role="switch"
                            checked={splitPayment}
                            onChange={(event) => setSplitPayment(event.target.checked)}
                            aria-labelledby="splitPaymentLabel"
                            aria-describedby="splitPaymentHint"
                            className="peer sr-only"
                        />
                        <span
                            aria-hidden="true"
                            className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2"
                        />
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5"
                        />
                    </span>
                </label>

                <div className="rounded-lg border border-slate-200 p-4">
                    <label htmlFor="includeBankDetails" className="flex cursor-pointer items-start gap-3">
                        <input
                            id="includeBankDetails"
                            type="checkbox"
                            checked={bankDetailsOnPdf !== null}
                            disabled={!bankDetails}
                            onChange={(event) => setIncludeBankDetails(event.target.checked)}
                            aria-labelledby="includeBankDetailsLabel"
                            aria-describedby="includeBankDetailsHint"
                            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-blue-600 disabled:cursor-not-allowed"
                        />
                        <span>
                            <span id="includeBankDetailsLabel" className="block text-sm font-medium text-slate-600">
                                Include bank transfer details in PDF
                            </span>
                            <span id="includeBankDetailsHint" className="mt-0.5 block text-xs text-slate-500">
                                {bankDetailsHint(bankDetails)}
                            </span>
                        </span>
                    </label>
                    {bankDetailsOnPdf && (
                        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-slate-50 px-3 py-2.5 text-xs">
                            {listBankDetails(bankDetailsOnPdf).map((row) => (
                                <Fragment key={row.label}>
                                    <dt className="text-slate-500">{row.label}</dt>
                                    <dd className="font-medium break-words text-slate-700">{row.value}</dd>
                                </Fragment>
                            ))}
                        </dl>
                    )}
                </div>

                <div className="space-y-2 border-t border-slate-200 pt-4">
                    <div className="flex items-center justify-between text-sm text-slate-500">
                        <span>Subtotal</span>
                        <span>{formatCurrency(subtotal, currency)}</span>
                    </div>
                    {bufferPercent > 0 && (
                        <div className="flex items-center justify-between text-sm text-slate-500">
                            <span>Buffer ({bufferPercent}%)</span>
                            <span>{formatCurrency(bufferAmount, currency)}</span>
                        </div>
                    )}
                    {profitPercent > 0 && (
                        <div className="flex items-center justify-between text-sm text-slate-500">
                            <span>Profit Margin ({profitPercent}%)</span>
                            <span>{formatCurrency(profitAmount, currency)}</span>
                        </div>
                    )}
                    {paymentInstallments.map((installment) => (
                        <div key={installment.label} className="flex items-center justify-between text-sm text-slate-500">
                            <span>{installment.label}</span>
                            <span>{formatCurrency(installment.amount, currency)}</span>
                        </div>
                    ))}
                    <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-3">
                        <span className="text-sm font-semibold text-slate-600">Grand Total</span>
                        <span className="text-xl font-bold text-blue-600">{formatCurrency(total, currency)}</span>
                    </div>
                </div>
            </fieldset>

            {error && <p className="text-sm text-red-600">Something went wrong — please try again.</p>}

            <div className="flex justify-end gap-3">
                <button
                    type="button"
                    onClick={handleExport}
                    disabled={exporting}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:border-slate-400 disabled:opacity-60"
                >
                    {exporting ? 'Exporting…' : 'Export PDF'}
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:border-slate-400"
                >
                    {readOnly ? 'Close' : 'Cancel'}
                </button>
                {!readOnly && (
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                    >
                        {saving ? 'Saving…' : 'Save Quote'}
                    </button>
                )}
            </div>
        </div>
    )
}

function FilterTabs({ active, onChange }: { active: QuoteStatus | 'all'; onChange: (value: QuoteStatus | 'all') => void }) {
    return (
        <div className="flex flex-wrap gap-2">
            {filterTabs.map((tab) => (
                <button
                    key={tab.value}
                    type="button"
                    onClick={() => onChange(tab.value)}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                        active === tab.value ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-600 hover:border-slate-400'
                    }`}
                >
                    {tab.label}
                </button>
            ))}
        </div>
    )
}

const QuoteInvoiceLink = ({ quote, canConvert }: { quote: Quote; canConvert: boolean }) => {
    if (quote.status === 'rejected' || (!canConvert && !quote.invoiceNumber)) return null

    return (
        <Link
            to={quote.invoiceNumber ? `/admin/invoices?search=${quote.invoiceNumber}` : `/admin/invoices?quote=${quote.id}`}
            aria-label={quote.invoiceNumber ? `Open ${quote.invoiceNumber}` : `Convert ${quote.clientName}’s quote to an invoice`}
            className="font-medium whitespace-nowrap text-blue-600 hover:text-blue-500"
        >
            {quote.invoiceNumber ?? 'Convert to invoice'}
        </Link>
    )
}

export function AdminQuotes() {
    // Editors share this page but can't open invoices; the CEO can open but not write.
    const { staff } = useAuth()
    const canConvert = canChangeAccounts(staff.role)
    const canInvoice = canConvert || staff.role === 'ceo'
    const readOnly = !canChangeQuotes(staff.role)
    const [filter, setFilter] = useState<QuoteStatus | 'all'>('all')
    const { quotes, reload } = useQuotes(filter)
    const [panelOpen, setPanelOpen] = useState(false)
    const [editing, setEditing] = useState<Quote | null>(null)

    function openCreate() {
        setEditing(null)
        setPanelOpen(true)
    }

    function openEdit(quote: Quote) {
        setEditing(quote)
        setPanelOpen(true)
    }

    function handleSaved() {
        setPanelOpen(false)
        reload()
    }

    return (
        <div>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold">Quotes</h1>
                {!readOnly && (
                    <button
                        type="button"
                        onClick={openCreate}
                        className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
                    >
                        New Quote
                    </button>
                )}
            </div>

            <div className="mt-6">
                <FilterTabs active={filter} onChange={setFilter} />
            </div>

            <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
                {quotes === null ? (
                    <div className="divide-y divide-slate-200">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="flex items-center gap-4 px-6 py-4">
                                <Skeleton className="h-3.5 w-32" />
                                <Skeleton className="h-3.5 w-24" />
                                <Skeleton className="h-3.5 w-20" />
                                <Skeleton className="ml-auto h-5 w-16 rounded-full" />
                            </div>
                        ))}
                    </div>
                ) : quotes.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">{readOnly ? 'No quotes yet.' : 'No quotes yet — create your first one.'}</div>
                ) : (
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="border-b border-slate-200 text-xs text-slate-500">
                            <tr>
                                <th className="px-6 py-3 font-medium">Client</th>
                                <th className="px-6 py-3 font-medium">Date</th>
                                <th className="px-6 py-3 font-medium">Total</th>
                                <th className="px-6 py-3 font-medium">Status</th>
                                {canInvoice && <th className="px-6 py-3 text-right font-medium">Invoice</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {quotes.map((quote) => (
                                <tr
                                    key={quote.id}
                                    onClick={() => openEdit(quote)}
                                    className="cursor-pointer hover:bg-slate-100"
                                >
                                    <td className="px-6 py-3 font-medium">{quote.clientName}</td>
                                    <td className="px-6 py-3 text-slate-500">{formatDate(quote.createdAt)}</td>
                                    <td className="px-6 py-3 text-slate-500">
                                        {formatCurrency(
                                            calcGrandTotal(calcQuoteTotal(quote.lineItems), quote.bufferPercent, quote.profitPercent),
                                            quote.currency,
                                        )}
                                    </td>
                                    <td className="px-6 py-3">
                                        <StatusBadge status={quote.status} />
                                    </td>
                                    {canInvoice && (
                                        // The row opens the quote; the link inside it must not.
                                        <td className="px-6 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                                            <QuoteInvoiceLink quote={quote} canConvert={canConvert} />
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            <SlidePanel open={panelOpen} title={readOnly ? 'Quote' : editing ? 'Edit Quote' : 'Create Quote'} onClose={() => setPanelOpen(false)}>
                <QuoteForm quote={editing} readOnly={readOnly} onSaved={handleSaved} onClose={() => setPanelOpen(false)} />
            </SlidePanel>
        </div>
    )
}
