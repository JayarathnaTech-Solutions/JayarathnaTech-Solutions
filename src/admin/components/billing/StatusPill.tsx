import { invoiceStatusLabels } from '../../../lib/invoices'
import type { InvoiceStatus, ReceiptStatus } from '../../../types'

const success = 'border-admin-success/20 bg-admin-success/10 text-admin-success'
const warning = 'border-admin-warning/20 bg-admin-warning/10 text-admin-warning'
const danger = 'border-admin-danger/20 bg-admin-danger/10 text-admin-danger'
const neutral = 'border-admin-line-strong bg-admin-raised text-admin-body'

const pillClasses: Record<InvoiceStatus | ReceiptStatus, string> = {
    due: warning,
    partially_paid: warning,
    overdue: danger,
    paid: success,
    valid: success,
    void: neutral,
}

const labels: Record<InvoiceStatus | ReceiptStatus, string> = { ...invoiceStatusLabels, valid: 'Valid' }

export const StatusPill = ({ status }: { status: InvoiceStatus | ReceiptStatus }) => (
    <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap uppercase ${pillClasses[status]}`}
    >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {labels[status]}
    </span>
)
