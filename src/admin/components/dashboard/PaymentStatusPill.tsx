import { paymentStatusLabels } from '../../../lib/dashboardMetrics'
import type { InvoiceStatus } from '../../../types'

const successClass = 'border-admin-success/20 bg-admin-success/10 text-admin-success'
const pendingClass = 'border-admin-warning/20 bg-admin-warning/10 text-admin-warning'

const pillClasses: Record<InvoiceStatus, string> = {
    pending: pendingClass,
    proof_submitted: pendingClass,
    verified: successClass,
}

export const PaymentStatusPill = ({ status }: { status: InvoiceStatus }) => (
    <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap uppercase ${pillClasses[status]}`}
    >
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {paymentStatusLabels[status]}
    </span>
)
