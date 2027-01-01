import { useState, type FormEvent } from 'react'
import { Download, Pencil, Plus, Trash2 } from 'lucide-react'
import { exportAgreementPdf } from '../../lib/agreementPdf'
import { deleteAgreement, saveAgreement } from '../../lib/agreements'
import { formatDay, toDay } from '../../lib/invoices'
import { defaultPaymentPlan, paymentPlanOptions } from '../../lib/paymentPlan'
import { adminIconButtonClass, adminPrimaryButtonClass } from '../../lib/ui'
import { useAgreements } from '../../lib/useAgreements'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { SlidePanel } from '../../components/SlidePanel'
import { BillingLoading, BillingRow, BillingTable, cellClass } from '../components/billing/BillingTable'
import { FormFooter, SelectInput, TextInput } from '../components/billing/FormParts'
import { useSaving } from '../components/billing/useSaving'
import type { IAgreement, IAgreementInput, PaymentPlan } from '../../types'

interface AgreementFormProps {
    agreement: IAgreement | null
    onSaved: () => void
    onCancel: () => void
}

interface AgreementRowProps {
    agreement: IAgreement
    onDownload: () => void
    onEdit: () => void
    onDelete: () => void
}

const columns = [
    { label: 'Client' },
    { label: 'Effective date' },
    { label: 'Payment' },
    { label: 'Saved' },
    { label: 'Actions', align: 'right' },
] as const

const paymentPlanLabels: Record<PaymentPlan, string> = {
    three: '30/30/40 split',
    two: '50/50 split',
    full: 'Full payment',
}

const startAgreement = (): IAgreementInput => ({
    clientName: '',
    clientAddress: '',
    clientNic: '',
    effectiveDate: toDay(new Date()),
    paymentPlan: defaultPaymentPlan,
})

const nameOf = (agreement: IAgreement) => agreement.clientName || 'Unnamed client'

const AgreementForm = ({ agreement, onSaved, onCancel }: AgreementFormProps) => {
    const [input, setInput] = useState<IAgreementInput>(() => agreement ?? startAgreement())
    const { saving, problem, save } = useSaving()

    const change = (changes: Partial<IAgreementInput>) => setInput((current) => ({ ...current, ...changes }))

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        void save(async () => {
            await saveAgreement(input, agreement?.id ?? null)
            onSaved()
        })
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <p className="text-sm text-admin-body">
                Anything left blank prints as a placeholder, such as [Client Address], to fill in by hand.
            </p>
            <TextInput
                id="clientName"
                label="Client or company name"
                value={input.clientName}
                onChange={(clientName) => change({ clientName })}
                placeholder="FinCorp (Pvt) Ltd"
            />
            <TextInput
                id="clientAddress"
                label="Client address"
                value={input.clientAddress}
                onChange={(clientAddress) => change({ clientAddress })}
                placeholder="No. 12, Main Street, Colombo, Sri Lanka"
            />
            <TextInput
                id="clientNic"
                label="Client NIC (individuals only)"
                value={input.clientNic}
                onChange={(clientNic) => change({ clientNic })}
                placeholder="200012345678"
            />
            <TextInput
                id="effectiveDate"
                label="Effective date"
                type="date"
                value={input.effectiveDate}
                onChange={(effectiveDate) => change({ effectiveDate })}
            />
            <SelectInput
                id="paymentPlan"
                label="Payment Plan"
                value={input.paymentPlan}
                onChange={(paymentPlan) => change({ paymentPlan: paymentPlan as PaymentPlan })}
                options={paymentPlanOptions}
            />
            <FormFooter problem={problem} saving={saving} submitLabel="Save agreement" onCancel={onCancel} />
        </form>
    )
}

const AgreementRow = ({ agreement, onDownload, onEdit, onDelete }: AgreementRowProps) => {
    const actions = [
        { label: 'Download', icon: Download, onClick: onDownload },
        { label: 'Edit', icon: Pencil, onClick: onEdit },
        { label: 'Delete', icon: Trash2, onClick: onDelete },
    ]

    return (
        <BillingRow>
            <td className={`${cellClass} max-w-64 truncate font-medium text-white`}>{nameOf(agreement)}</td>
            <td className={`${cellClass} whitespace-nowrap`}>
                {agreement.effectiveDate ? formatDay(agreement.effectiveDate) : '—'}
            </td>
            <td className={`${cellClass} whitespace-nowrap`}>{paymentPlanLabels[agreement.paymentPlan]}</td>
            <td className={`${cellClass} whitespace-nowrap`}>{formatDay(agreement.signedOn)}</td>
            <td className={`${cellClass} text-right whitespace-nowrap`}>
                {actions.map(({ label, icon: Icon, onClick }) => (
                    <button
                        key={label}
                        type="button"
                        aria-label={`${label} ${nameOf(agreement)}’s agreement`}
                        title={label}
                        onClick={onClick}
                        className={adminIconButtonClass}
                    >
                        <Icon size={16} aria-hidden="true" />
                    </button>
                ))}
            </td>
        </BillingRow>
    )
}

export const AdminAgreements = () => {
    const { agreements, error, reload } = useAgreements()
    const [panel, setPanel] = useState<{ agreement: IAgreement | null } | null>(null)
    const [deleting, setDeleting] = useState<IAgreement | null>(null)
    const [problem, setProblem] = useState<string | null>(null)

    const run = async (action: () => Promise<unknown>, failure: string) => {
        setProblem(null)
        try {
            await action()
        } catch {
            setProblem(failure)
        }
    }

    const handleDelete = (agreement: IAgreement) => {
        setDeleting(null)
        void run(async () => {
            await deleteAgreement(agreement.id)
            await reload()
        }, 'Couldn’t delete the agreement. Check your connection and try again.')
    }

    const alert = error ? 'Couldn’t load the agreements. Check your connection and refresh the page.' : problem

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-white">Agreements</h1>
                    <p className="mt-1 text-sm text-admin-body">Software development agreements, saved to download again any time.</p>
                </div>
                <button type="button" onClick={() => setPanel({ agreement: null })} className={adminPrimaryButtonClass}>
                    <Plus size={16} aria-hidden="true" />
                    New agreement
                </button>
            </div>

            {alert && (
                <p
                    role="alert"
                    className="rounded-xl border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger"
                >
                    {alert}
                </p>
            )}
            {!error && !agreements && <BillingLoading />}
            {agreements && (
                <BillingTable
                    label="Agreements"
                    columns={[...columns]}
                    isEmpty={agreements.length === 0}
                    emptyText="No agreements yet."
                >
                    {agreements.map((agreement) => (
                        <AgreementRow
                            key={agreement.id}
                            agreement={agreement}
                            onDownload={() =>
                                void run(() => exportAgreementPdf(agreement), 'Couldn’t make the PDF. Please try again.')
                            }
                            onEdit={() => setPanel({ agreement })}
                            onDelete={() => setDeleting(agreement)}
                        />
                    ))}
                </BillingTable>
            )}

            <SlidePanel
                open={panel !== null}
                title={panel?.agreement ? 'Edit agreement' : 'New agreement'}
                onClose={() => setPanel(null)}
            >
                {panel && (
                    <AgreementForm
                        agreement={panel.agreement}
                        onSaved={() => {
                            setPanel(null)
                            void reload()
                        }}
                        onCancel={() => setPanel(null)}
                    />
                )}
            </SlidePanel>
            <ConfirmDialog
                open={deleting !== null}
                title="Delete this agreement?"
                message={`${deleting ? nameOf(deleting) : ''}’s agreement will be removed for good. PDFs you already downloaded are not affected.`}
                onConfirm={() => deleting && handleDelete(deleting)}
                onCancel={() => setDeleting(null)}
            />
        </div>
    )
}
