import { useState, type FormEvent } from 'react'
import { recordPayment } from '../../../lib/billing'
import { findPaymentProblem, invoiceBalance, paymentMethodLabels, toDay } from '../../../lib/invoices'
import { formatMoney } from '../../../lib/dashboardMetrics'
import { FormFooter, SelectInput, TextInput } from './FormParts'
import { useSaving } from './useSaving'
import type { IInvoice, PaymentMethod } from '../../../types'

interface PaymentFormProps {
    invoice: IInvoice
    staffEmail: string
    onSaved: (receiptNumber: string) => void
    onCancel: () => void
}

const methodOptions = Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))

export const PaymentForm = ({ invoice, staffEmail, onSaved, onCancel }: PaymentFormProps) => {
    const balance = invoiceBalance(invoice)
    const [amount, setAmount] = useState(String(balance))
    const [paymentDate, setPaymentDate] = useState(() => toDay(new Date()))
    const [method, setMethod] = useState<PaymentMethod>('bank_transfer')
    const { saving, problem, setProblem, save } = useSaving()

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        const found = paymentDate === '' ? 'Enter the payment date.' : findPaymentProblem(invoice, Number(amount))
        if (found) {
            setProblem(found)
            return
        }
        void save(async () =>
            onSaved(await recordPayment(invoice, { amount: Number(amount), paymentDate, method }, staffEmail)),
        )
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <p className="text-sm text-admin-body">
                {invoice.billTo.name || 'The customer'} still owes{' '}
                <span className="font-semibold text-white">{formatMoney(balance, invoice.currency)}</span> on{' '}
                {invoice.number}. Saving creates a receipt.
            </p>
            <TextInput
                id="payment-amount"
                label={`Amount received (${invoice.currency})`}
                type="number"
                value={amount}
                onChange={setAmount}
            />
            <TextInput id="payment-date" label="Payment date" type="date" value={paymentDate} onChange={setPaymentDate} />
            <SelectInput
                id="payment-method"
                label="Paid by"
                value={method}
                onChange={(value) => setMethod(value as PaymentMethod)}
                options={methodOptions}
            />
            <FormFooter problem={problem} saving={saving} submitLabel="Save payment" onCancel={onCancel} />
        </form>
    )
}
