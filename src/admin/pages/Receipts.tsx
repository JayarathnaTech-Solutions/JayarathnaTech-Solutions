import { useState } from 'react'
import { Link } from 'react-router'
import { Ban, Download } from 'lucide-react'
import { voidReceipt } from '../../lib/billing'
import { exportReceiptPdf } from '../../lib/billingPdf'
import { formatMoney } from '../../lib/dashboardMetrics'
import { formatDay, paymentMethodLabels } from '../../lib/invoices'
import { adminIconButtonClass } from '../../lib/ui'
import { useBilling } from '../../lib/useBilling'
import { SlidePanel } from '../../components/SlidePanel'
import { canChangeAccounts } from '../adminNav'
import { useAuth } from '../AuthContext'
import { BillingError, BillingLoading, BillingRow, BillingTable, cellClass } from '../components/billing/BillingTable'
import { StatusPill } from '../components/billing/StatusPill'
import { VoidForm } from '../components/billing/VoidForm'
import type { IReceipt } from '../../types'

const columns = [
    { label: 'Number' },
    { label: 'Invoice' },
    { label: 'Customer' },
    { label: 'Payment date' },
    { label: 'Paid by' },
    { label: 'Status' },
    { label: 'Amount', align: 'right' },
    { label: 'Actions', align: 'right' },
] as const

const ReceiptRow = ({ receipt, canChange, onVoid }: { receipt: IReceipt; canChange: boolean; onVoid: () => void }) => (
    <BillingRow>
        <td className={`${cellClass} font-medium whitespace-nowrap text-white`}>{receipt.number}</td>
        <td className={`${cellClass} whitespace-nowrap`}>
            <Link
                to={`/admin/invoices?search=${receipt.invoiceNumber}`}
                className="text-admin-accent-light transition-colors duration-200 hover:text-white"
            >
                {receipt.invoiceNumber}
            </Link>
        </td>
        <td className={`${cellClass} max-w-52 truncate text-white`}>{receipt.receivedFrom.name || 'Unknown customer'}</td>
        <td className={`${cellClass} whitespace-nowrap`}>{formatDay(receipt.paymentDate)}</td>
        <td className={`${cellClass} whitespace-nowrap`}>{paymentMethodLabels[receipt.method]}</td>
        <td className={cellClass}>
            <StatusPill status={receipt.voidedAt ? 'void' : 'valid'} />
        </td>
        <td className={`${cellClass} text-right font-medium whitespace-nowrap text-white tabular-nums`}>
            {formatMoney(receipt.amount, receipt.currency)}
        </td>
        <td className={`${cellClass} text-right whitespace-nowrap`}>
            <button
                type="button"
                aria-label={`Download ${receipt.number}`}
                title="Download PDF"
                onClick={() => void exportReceiptPdf(receipt)}
                className={adminIconButtonClass}
            >
                <Download size={16} aria-hidden="true" />
            </button>
            {canChange && (
                <button
                    type="button"
                    aria-label={`Void ${receipt.number}`}
                    // An old payment has no receipt of its own to void, only its invoice.
                    title={receipt.hasDocument ? 'Void' : 'Open the invoice to void this old payment'}
                    disabled={receipt.voidedAt !== undefined || !receipt.hasDocument}
                    onClick={onVoid}
                    className={adminIconButtonClass}
                >
                    <Ban size={16} aria-hidden="true" />
                </button>
            )}
        </td>
    </BillingRow>
)

export const AdminReceipts = () => {
    const { staff } = useAuth()
    const { billing, error, reload } = useBilling()
    const [voiding, setVoiding] = useState<IReceipt | null>(null)

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-2xl font-semibold text-white">Receipts</h1>
                <p className="mt-1 text-sm text-admin-body">Every payment you have received. Recording a payment on an invoice adds one here.</p>
            </div>

            {error && <BillingError />}
            {!error && !billing && <BillingLoading />}
            {billing && (
                <BillingTable
                    label="Receipts"
                    columns={[...columns]}
                    isEmpty={billing.receipts.length === 0}
                    emptyText="No receipts yet."
                >
                    {billing.receipts.map((receipt) => (
                        <ReceiptRow
                            key={receipt.id}
                            receipt={receipt}
                            canChange={canChangeAccounts(staff.role)}
                            onVoid={() => setVoiding(receipt)}
                        />
                    ))}
                </BillingTable>
            )}

            <SlidePanel open={voiding !== null} title={`Void ${voiding?.number ?? ''}`} onClose={() => setVoiding(null)}>
                {voiding && (
                    <VoidForm
                        number={voiding.number}
                        effect={`${formatMoney(voiding.amount, voiding.currency)} will be owed again on ${voiding.invoiceNumber}.`}
                        onVoid={async (reason) => {
                            await voidReceipt(voiding.id, reason, staff.email)
                            setVoiding(null)
                            void reload()
                        }}
                        onCancel={() => setVoiding(null)}
                    />
                )}
            </SlidePanel>
        </div>
    )
}
