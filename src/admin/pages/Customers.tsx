import { useState, type FormEvent } from 'react'
import { collection, orderBy, query } from 'firebase/firestore'
import { Pencil, Plus } from 'lucide-react'
import { db } from '../../firebase/config'
import { saveCustomer } from '../../lib/customers'
import { customerFromDoc } from '../../lib/firestore'
import { formatDate } from '../../lib/format'
import { adminIconButtonClass, adminPrimaryButtonClass } from '../../lib/ui'
import { useFirestoreCollection } from '../../lib/useFirestoreCollection'
import { SlidePanel } from '../../components/SlidePanel'
import { canChangeAccounts } from '../adminNav'
import { useAuth } from '../AuthContext'
import { BillingLoading, BillingRow, BillingTable, cellClass } from '../components/billing/BillingTable'
import { ContactFields } from '../components/billing/ContactFields'
import { FormFooter } from '../components/billing/FormParts'
import { useSaving } from '../components/billing/useSaving'
import type { Customer, IBillingContact } from '../../types'

interface CustomerFormProps {
    customer: Customer | null
    onSaved: () => void
    onCancel: () => void
}

const columns = [
    { label: 'Name' },
    { label: 'Company' },
    { label: 'Phone' },
    { label: 'Email' },
    { label: 'Added' },
] as const

const actionsColumn = { label: 'Actions', align: 'right' } as const

const emptyContact: IBillingContact = { name: '', company: '', phone: '', email: '', address: '' }

const CustomerForm = ({ customer, onSaved, onCancel }: CustomerFormProps) => {
    const [contact, setContact] = useState<IBillingContact>(customer ?? emptyContact)
    const { saving, problem, setProblem, save } = useSaving()

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        if (contact.name.trim() === '') {
            setProblem('Enter the customer’s name.')
            return
        }
        void save(async () => {
            await saveCustomer(contact, customer?.id ?? null)
            onSaved()
        })
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <ContactFields contact={contact} onChange={setContact} />
            {customer && (
                <p className="text-xs text-admin-body">Invoices already issued keep the details they were issued with.</p>
            )}
            <FormFooter problem={problem} saving={saving} submitLabel="Save customer" onCancel={onCancel} />
        </form>
    )
}

export const AdminCustomers = () => {
    const { staff } = useAuth()
    const canChange = canChangeAccounts(staff.role)
    const { data: customers, reload } = useFirestoreCollection(
        () => query(collection(db, 'customers'), orderBy('createdAt', 'desc')),
        customerFromDoc,
    )
    const [panel, setPanel] = useState<{ customer: Customer | null } | null>(null)

    const handleSaved = () => {
        setPanel(null)
        void reload()
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-white">Customers</h1>
                    <p className="mt-1 text-sm text-admin-body">Contact details to fill invoices in from.</p>
                </div>
                {canChange && (
                    <button type="button" onClick={() => setPanel({ customer: null })} className={adminPrimaryButtonClass}>
                        <Plus size={16} aria-hidden="true" />
                        New customer
                    </button>
                )}
            </div>

            {customers === null ? (
                <BillingLoading />
            ) : (
                <BillingTable
                    label="Customers"
                    columns={canChange ? [...columns, actionsColumn] : [...columns]}
                    isEmpty={customers.length === 0}
                    emptyText="No customers yet."
                >
                    {customers.map((customer) => (
                        <BillingRow key={customer.id}>
                            <td className={`${cellClass} max-w-52 truncate font-medium text-white`}>{customer.name}</td>
                            <td className={`${cellClass} max-w-52 truncate`}>{customer.company || '—'}</td>
                            <td className={`${cellClass} whitespace-nowrap`}>{customer.phone || '—'}</td>
                            <td className={cellClass}>{customer.email || '—'}</td>
                            <td className={`${cellClass} whitespace-nowrap`}>{formatDate(customer.createdAt)}</td>
                            {canChange && (
                                <td className={`${cellClass} text-right`}>
                                    <button
                                        type="button"
                                        aria-label={`Edit ${customer.name}`}
                                        title="Edit"
                                        onClick={() => setPanel({ customer })}
                                        className={adminIconButtonClass}
                                    >
                                        <Pencil size={16} aria-hidden="true" />
                                    </button>
                                </td>
                            )}
                        </BillingRow>
                    ))}
                </BillingTable>
            )}

            <SlidePanel
                open={panel !== null}
                title={panel?.customer ? 'Edit customer' : 'New customer'}
                onClose={() => setPanel(null)}
            >
                {panel && <CustomerForm customer={panel.customer} onSaved={handleSaved} onCancel={() => setPanel(null)} />}
            </SlidePanel>
        </div>
    )
}
