import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Pencil, Trash2 } from 'lucide-react'
import { addDoc, collection, orderBy, query, serverTimestamp, where } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { customerFromDoc, engagementFromDoc } from '../../lib/firestore'
import { useFirestoreCollection } from '../../lib/useFirestoreCollection'
import { formatCurrency } from '../../lib/quote'
import { engagementStatusLabels } from '../../lib/engagement'
import { deleteEngagement, updateEngagementDetails } from '../../lib/engagements'
import { useAuth } from '../AuthContext'
import { useDevelopers } from '../useDevelopers'
import { SlidePanel } from '../../components/SlidePanel'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { StatusBadge } from '../../components/StatusBadge'
import { inputClass } from '../../lib/ui'
import { Skeleton } from '../../components/Skeleton'
import type { Customer, Engagement, IEditEngagementFormProps, StaffMember } from '../../types'

function useEngagements() {
    const { staff } = useAuth()
    const { data: engagements, reload } = useFirestoreCollection(
        () =>
            staff.role === 'admin'
                ? query(collection(db, 'engagements'), orderBy('createdAt', 'desc'))
                : query(collection(db, 'engagements'), where('assignedDeveloperEmails', 'array-contains', staff.email), orderBy('createdAt', 'desc')),
        engagementFromDoc,
        [staff.role, staff.email],
    )

    return { engagements, reload }
}

function useCustomers() {
    const { data } = useFirestoreCollection(
        () => query(collection(db, 'customers'), orderBy('createdAt', 'desc')),
        customerFromDoc,
    )

    return data
}

function NewEngagementForm({
    customers,
    developers,
    createdBy,
    onSaved,
    onCancel,
}: {
    customers: Customer[]
    developers: StaffMember[]
    createdBy: string
    onSaved: () => void
    onCancel: () => void
}) {
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState(false)
    const [assignedEmails, setAssignedEmails] = useState<string[]>([])

    function toggleDeveloper(email: string) {
        setAssignedEmails((current) => (current.includes(email) ? current.filter((e) => e !== email) : [...current, email]))
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setSaving(true)
        setError(false)

        const formData = new FormData(event.currentTarget)
        const customerId = String(formData.get('customerId') ?? '')
        const customer = customers.find((c) => c.id === customerId)
        if (!customer) {
            setError(true)
            setSaving(false)
            return
        }

        try {
            await addDoc(collection(db, 'engagements'), {
                customerId: customer.id,
                customerEmail: customer.email,
                title: String(formData.get('title') ?? '').trim(),
                description: String(formData.get('description') ?? '').trim(),
                totalValue: 0,
                currency: 'USD',
                status: 'pending_advance',
                assignedDeveloperEmails: assignedEmails,
                sprints: [],
                advanceInvoiceId: '',
                finalInvoiceId: '',
                createdBy,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            })
            onSaved()
        } catch {
            setError(true)
            setSaving(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            <div>
                <label htmlFor="customerId" className="mb-1.5 block text-sm font-medium text-slate-600">
                    Customer
                </label>
                <select id="customerId" name="customerId" required defaultValue="" className={inputClass}>
                    <option value="" disabled>
                        Select customer
                    </option>
                    {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                            {customer.name} ({customer.email})
                        </option>
                    ))}
                </select>
            </div>
            <div>
                <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-slate-600">
                    Title
                </label>
                <input id="title" name="title" type="text" required placeholder="Website Rebuild" className={inputClass} />
            </div>
            <div>
                <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-slate-600">
                    Description
                </label>
                <textarea id="description" name="description" rows={3} className={inputClass} />
            </div>
            <div>
                <p className="mb-1.5 block text-sm font-medium text-slate-600">Assign Team</p>
                {developers.length === 0 ? (
                    <p className="text-sm text-slate-500">No developer, QA, or intern accounts yet — add one in Staff first.</p>
                ) : (
                    <div className="space-y-2">
                        {developers.map((dev) => (
                            <label key={dev.id} className="flex items-center gap-2 text-sm text-slate-600">
                                <input
                                    type="checkbox"
                                    checked={assignedEmails.includes(dev.email)}
                                    onChange={() => toggleDeveloper(dev.email)}
                                    className="h-4 w-4 rounded border-slate-300 bg-slate-50"
                                />
                                {dev.name || dev.email}
                                <StatusBadge status={dev.role} />
                            </label>
                        ))}
                    </div>
                )}
            </div>

            {error && <p className="text-sm text-red-600">Something went wrong — please try again.</p>}

            <div className="flex justify-end gap-3 pt-2">
                <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:border-slate-400"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                >
                    {saving ? 'Creating…' : 'Create Engagement'}
                </button>
            </div>
        </form>
    )
}

// Only the title and description: the customer is fixed because the invoices
// are already addressed to them, and the team, contract value and sprints are
// edited on the engagement's own page.
const EditEngagementForm = ({ engagement, onSaved, onCancel }: IEditEngagementFormProps) => {
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState(false)
    const [titleMissing, setTitleMissing] = useState(false)

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        const title = String(formData.get('title') ?? '').trim()
        setTitleMissing(title === '')
        if (title === '') return

        setSaving(true)
        setError(false)
        try {
            await updateEngagementDetails(engagement.id, {
                title,
                description: String(formData.get('description') ?? '').trim(),
            })
            onSaved()
        } catch {
            setError(true)
            setSaving(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            <div>
                <label htmlFor="edit-engagement-title" className="mb-1.5 block text-sm font-medium text-slate-600">
                    Title
                </label>
                <input
                    id="edit-engagement-title"
                    name="title"
                    type="text"
                    required
                    defaultValue={engagement.title}
                    aria-invalid={titleMissing}
                    aria-errormessage={titleMissing ? 'edit-engagement-title-error' : undefined}
                    className={inputClass}
                />
                {titleMissing && (
                    <p id="edit-engagement-title-error" className="mt-1.5 text-sm text-red-600">
                        Enter a title.
                    </p>
                )}
            </div>
            <div>
                <label htmlFor="edit-engagement-description" className="mb-1.5 block text-sm font-medium text-slate-600">
                    Description
                </label>
                <textarea
                    id="edit-engagement-description"
                    name="description"
                    rows={3}
                    defaultValue={engagement.description}
                    className={inputClass}
                />
            </div>

            {error && <p className="text-sm text-red-600">Something went wrong — please try again.</p>}

            <div className="flex justify-end gap-3 pt-2">
                <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 hover:border-slate-400"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
                >
                    {saving ? 'Saving…' : 'Save Changes'}
                </button>
            </div>
        </form>
    )
}

export function AdminEngagements() {
    const { staff } = useAuth()
    const { engagements, reload } = useEngagements()
    const customers = useCustomers()
    const developers = useDevelopers()
    const navigate = useNavigate()
    const [panelOpen, setPanelOpen] = useState(false)
    const [editing, setEditing] = useState<Engagement | null>(null)
    // Kept after the dialog closes so its text doesn't blank out mid-animation.
    const [deleting, setDeleting] = useState<Engagement | null>(null)
    const [deleteOpen, setDeleteOpen] = useState(false)
    const [removing, setRemoving] = useState(false)
    const [deleteError, setDeleteError] = useState('')
    const isAdmin = staff.role === 'admin'

    function handleSaved() {
        setPanelOpen(false)
        reload()
    }

    const openCreate = () => {
        setEditing(null)
        setPanelOpen(true)
    }

    const openEdit = (engagement: Engagement) => {
        setEditing(engagement)
        setPanelOpen(true)
    }

    const openDelete = (engagement: Engagement) => {
        setDeleting(engagement)
        setDeleteOpen(true)
    }

    const handleDelete = async () => {
        if (!deleting || removing) return
        setRemoving(true)
        setDeleteError('')
        try {
            await deleteEngagement(deleting.id)
            reload()
        } catch {
            setDeleteError(`Couldn't delete "${deleting.title}" — please try again.`)
        } finally {
            setRemoving(false)
            setDeleteOpen(false)
        }
    }

    return (
        <div>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold">Engagements</h1>
                {isAdmin && (
                    <button
                        type="button"
                        onClick={openCreate}
                        className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
                    >
                        New Engagement
                    </button>
                )}
            </div>

            {deleteError && (
                <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {deleteError}
                </p>
            )}

            <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {engagements === null ? (
                    <div className="divide-y divide-slate-200">
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="flex items-center gap-4 px-6 py-4">
                                <Skeleton className="h-3.5 w-32" />
                                <Skeleton className="h-3.5 w-40" />
                                <Skeleton className="ml-auto h-5 w-24 rounded-full" />
                            </div>
                        ))}
                    </div>
                ) : engagements.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">No engagements yet.</div>
                ) : (
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs text-slate-500">
                            <tr>
                                <th className="px-6 py-3 font-medium">Title</th>
                                <th className="px-6 py-3 font-medium">Customer</th>
                                <th className="px-6 py-3 font-medium">Total Value</th>
                                <th className="px-6 py-3 font-medium">Status</th>
                                {isAdmin && <th className="px-6 py-3 text-right font-medium">Actions</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {engagements.map((engagement) => (
                                <tr
                                    key={engagement.id}
                                    onClick={() => navigate(`/admin/engagements/${engagement.id}`)}
                                    className="cursor-pointer hover:bg-slate-100"
                                >
                                    <td className="px-6 py-3 font-medium">{engagement.title}</td>
                                    <td className="px-6 py-3 text-slate-500">{engagement.customerEmail}</td>
                                    <td className="px-6 py-3 text-slate-500">
                                        {engagement.totalValue > 0 ? formatCurrency(engagement.totalValue, engagement.currency) : '—'}
                                    </td>
                                    <td className="px-6 py-3">
                                        <StatusBadge status={engagementStatusLabels[engagement.status]} />
                                    </td>
                                    {isAdmin && (
                                        // The whole row opens the detail page, so the action
                                        // cell stops the click from reaching it.
                                        <td className="px-6 py-3" onClick={(event) => event.stopPropagation()}>
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => openEdit(engagement)}
                                                    aria-label={`Edit ${engagement.title}`}
                                                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                                                >
                                                    <Pencil size={16} strokeWidth={1.75} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openDelete(engagement)}
                                                    aria-label={`Delete ${engagement.title}`}
                                                    className="rounded-lg p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-600"
                                                >
                                                    <Trash2 size={16} strokeWidth={1.75} />
                                                </button>
                                            </div>
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            <SlidePanel open={panelOpen} title={editing ? 'Edit Engagement' : 'New Engagement'} onClose={() => setPanelOpen(false)}>
                {editing ? (
                    <EditEngagementForm
                        key={editing.id}
                        engagement={editing}
                        onSaved={handleSaved}
                        onCancel={() => setPanelOpen(false)}
                    />
                ) : customers === null || developers === null ? (
                    <Skeleton className="h-40 w-full" />
                ) : (
                    <NewEngagementForm
                        customers={customers}
                        developers={developers}
                        createdBy={staff.email}
                        onSaved={handleSaved}
                        onCancel={() => setPanelOpen(false)}
                    />
                )}
            </SlidePanel>

            <ConfirmDialog
                open={deleteOpen}
                title="Delete engagement?"
                message={`This permanently removes "${deleting?.title}" for the customer and the team, along with access to its invoices and chat. This can't be undone.`}
                confirmLabel={removing ? 'Deleting…' : 'Delete'}
                onConfirm={handleDelete}
                onCancel={() => setDeleteOpen(false)}
            />
        </div>
    )
}
