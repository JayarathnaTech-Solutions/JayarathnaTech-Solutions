import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { issueInvoice } from '../../../lib/billing'
import { addDays, calcInvoiceTotals, findInvoiceProblem, findSameInvoice, formatDay, invoiceItemsFromQuote, toDay } from '../../../lib/invoices'
import { formatMoney } from '../../../lib/dashboardMetrics'
import { adminIconButtonClass, adminLabelClass, inputClass } from '../../../lib/ui'
import { useInvoiceSources } from '../../../lib/useInvoiceSources'
import { ContactFields } from './ContactFields'
import { BillingLoading } from './BillingTable'
import { FormFooter, SelectInput, TextArea, TextInput } from './FormParts'
import { useSaving } from './useSaving'
import type {
    Currency,
    IBillingContact,
    IInvoice,
    IInvoiceItem,
    IInvoiceSources,
    INewInvoice,
    Quote,
} from '../../../types'

interface InvoiceFormProps {
    /** An existing invoice to copy; the copy gets its own number and today's date. */
    copyOf: IInvoice | null
    /** A quote to fill the form in from right away. */
    startQuoteId: string | null
    /** Invoices already issued, to warn before billing for the same thing twice. */
    invoices: IInvoice[]
    staffEmail: string
    onSaved: (number: string) => void
    onCancel: () => void
}

interface InvoiceFieldsProps extends InvoiceFormProps {
    sources: IInvoiceSources
}

interface ItemsEditorProps {
    items: IInvoiceItem[]
    onChange: (items: IInvoiceItem[]) => void
}

const PAYMENT_DAYS = 14

const emptyItem: IInvoiceItem = { name: '', description: '', quantity: 1, unitPrice: 0 }
const emptyContact: IBillingContact = { name: '', company: '', phone: '', email: '', address: '' }

const quoteFields = (quote: Quote) => ({
    billTo: { ...emptyContact, name: quote.clientName, email: quote.clientEmail },
    items: invoiceItemsFromQuote(quote),
    currency: quote.currency,
})

const startInvoice = (copyOf: IInvoice | null, quote: Quote | undefined): INewInvoice => {
    const today = toDay(new Date())

    return {
        billTo: copyOf?.billTo ?? emptyContact,
        issueDate: today,
        dueDate: addDays(today, PAYMENT_DAYS),
        items: copyOf?.items ?? [emptyItem],
        currency: copyOf?.currency ?? 'LKR',
        taxPercent: copyOf?.taxPercent ?? 0,
        notes: copyOf?.notes ?? '',
        ...(quote && quoteFields(quote)),
    }
}

const ItemsEditor = ({ items, onChange }: ItemsEditorProps) => {
    const update = (index: number, change: Partial<IInvoiceItem>) =>
        onChange(items.map((item, position) => (position === index ? { ...item, ...change } : item)))

    return (
        <fieldset className="space-y-3">
            <legend className={`mb-2 ${adminLabelClass}`}>Items</legend>
            {items.map((item, index) => {
                const position = index + 1

                return (
                    <div key={index} className="space-y-2 rounded-lg border border-admin-line-strong p-3">
                        <div className="flex gap-2">
                            <input
                                aria-label={`Item ${position} name`}
                                placeholder="Product or service"
                                value={item.name}
                                onChange={(event) => update(index, { name: event.target.value })}
                                className={inputClass}
                            />
                            {items.length > 1 && (
                                <button
                                    type="button"
                                    aria-label={`Remove item ${position}`}
                                    onClick={() => onChange(items.filter((_, other) => other !== index))}
                                    className={`mt-1 shrink-0 ${adminIconButtonClass}`}
                                >
                                    <X size={16} aria-hidden="true" />
                                </button>
                            )}
                        </div>
                        <input
                            aria-label={`Item ${position} description`}
                            placeholder="Description (optional)"
                            value={item.description}
                            onChange={(event) => update(index, { description: event.target.value })}
                            className={inputClass}
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <TextInput
                                id={`item-${index}-quantity`}
                                label="Quantity"
                                type="number"
                                value={String(item.quantity)}
                                onChange={(value) => update(index, { quantity: Number(value) })}
                            />
                            <TextInput
                                id={`item-${index}-price`}
                                label="Unit price"
                                type="number"
                                value={String(item.unitPrice)}
                                onChange={(value) => update(index, { unitPrice: Number(value) })}
                            />
                        </div>
                    </div>
                )
            })}
            <button
                type="button"
                onClick={() => onChange([...items, emptyItem])}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-admin-accent-light transition-colors duration-200 hover:text-white"
            >
                <Plus size={14} aria-hidden="true" />
                Add item
            </button>
        </fieldset>
    )
}

const InvoiceFields = ({ sources, copyOf, startQuoteId, invoices, staffEmail, onSaved, onCancel }: InvoiceFieldsProps) => {
    const { customers, quotes } = sources
    const startQuote = quotes.find((quote) => quote.id === startQuoteId)
    const [invoice, setInvoice] = useState(() => startInvoice(copyOf, startQuote))
    const [customerId, setCustomerId] = useState('')
    const [quoteId, setQuoteId] = useState(startQuote?.id ?? '')
    const { saving, problem, setProblem, save } = useSaving()

    const change = (changes: Partial<INewInvoice>) => setInvoice((current) => ({ ...current, ...changes }))
    const totals = calcInvoiceTotals(invoice.items, invoice.taxPercent)
    const sameInvoice = quoteId ? findSameInvoice(invoice, invoices) : undefined

    const fillFromCustomer = (id: string) => {
        setCustomerId(id)
        const customer = customers.find((option) => option.id === id)
        if (!customer) return

        const { name, company, phone, email, address } = customer
        change({ billTo: { name, company, phone, email, address } })
    }

    const fillFromQuote = (id: string) => {
        setQuoteId(id)
        const quote = quotes.find((option) => option.id === id)
        if (quote) change(quoteFields(quote))
    }

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        const found = findInvoiceProblem(invoice)
        if (found) {
            setProblem(found)
            return
        }
        void save(async () => onSaved(await issueInvoice(invoice, staffEmail, quoteId || undefined)))
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {quotes.length > 0 && (
                <SelectInput
                    id="invoice-quote"
                    label="Fill in from a quote"
                    value={quoteId}
                    onChange={fillFromQuote}
                    options={[
                        { value: '', label: 'No quote' },
                        ...quotes.map((quote) => ({
                            value: quote.id,
                            label: `${quote.clientName}: ${quote.lineItems[0]?.description ?? 'Quote'}`,
                        })),
                    ]}
                />
            )}
            {customers.length > 0 && (
                <SelectInput
                    id="invoice-customer"
                    label="Fill in from a customer"
                    value={customerId}
                    onChange={fillFromCustomer}
                    options={[
                        { value: '', label: 'Type the details below' },
                        ...customers.map((customer) => ({
                            value: customer.id,
                            label: customer.company ? `${customer.name}, ${customer.company}` : customer.name,
                        })),
                    ]}
                />
            )}

            <fieldset className="space-y-4">
                <legend className={`mb-2 ${adminLabelClass}`}>Bill to</legend>
                <ContactFields contact={invoice.billTo} onChange={(billTo) => change({ billTo })} />
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
                <TextInput
                    id="invoice-date"
                    label="Invoice date"
                    type="date"
                    value={invoice.issueDate}
                    onChange={(issueDate) => change({ issueDate })}
                />
                <TextInput
                    id="invoice-due"
                    label="Due date"
                    type="date"
                    value={invoice.dueDate}
                    onChange={(dueDate) => change({ dueDate })}
                />
                <SelectInput
                    id="invoice-currency"
                    label="Currency"
                    value={invoice.currency}
                    onChange={(currency) => change({ currency: currency as Currency })}
                    options={[
                        { value: 'LKR', label: 'LKR' },
                        { value: 'USD', label: 'USD' },
                    ]}
                />
                <TextInput
                    id="invoice-tax"
                    label="Tax %"
                    type="number"
                    value={String(invoice.taxPercent)}
                    onChange={(value) => change({ taxPercent: Number(value) })}
                />
            </div>

            <ItemsEditor items={invoice.items} onChange={(items) => change({ items })} />

            <TextArea
                id="invoice-notes"
                label="Notes on the invoice (optional)"
                value={invoice.notes}
                onChange={(notes) => change({ notes })}
            />

            <dl className="space-y-1.5 border-t border-admin-line-strong pt-4 text-sm text-admin-body">
                <div className="flex justify-between">
                    <dt>Subtotal</dt>
                    <dd>{formatMoney(totals.subtotal, invoice.currency)}</dd>
                </div>
                <div className="flex justify-between">
                    <dt>Tax</dt>
                    <dd>{formatMoney(totals.tax, invoice.currency)}</dd>
                </div>
                <div className="flex justify-between text-base font-semibold text-white">
                    <dt>Total</dt>
                    <dd>{formatMoney(totals.total, invoice.currency)}</dd>
                </div>
            </dl>

            <p className="text-xs text-admin-body">
                An issued invoice can’t be edited. If something is wrong, void it and issue a copy.
            </p>
            {sameInvoice && (
                <p role="note" className="rounded-lg border border-admin-accent/40 bg-admin-accent/10 px-3 py-2.5 text-sm text-white">
                    {sameInvoice.billTo.name} already has {sameInvoice.number} for {formatMoney(sameInvoice.total, sameInvoice.currency)}
                    , dated {formatDay(sameInvoice.issueDate)}. Issue this one only if it is for something else.
                </p>
            )}
            <FormFooter problem={problem} saving={saving} submitLabel="Issue invoice" onCancel={onCancel} />
        </form>
    )
}

export const InvoiceForm = (props: InvoiceFormProps) => {
    const sources = useInvoiceSources()

    // The form starts from the quote's details, so it has to be there first.
    if (props.startQuoteId && sources.isLoading) return <BillingLoading />
    return <InvoiceFields {...props} sources={sources} />
}
