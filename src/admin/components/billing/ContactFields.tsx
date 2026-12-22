import { TextArea, TextInput } from './FormParts'
import type { IBillingContact } from '../../../types'

interface ContactFieldsProps {
    contact: IBillingContact
    onChange: (contact: IBillingContact) => void
}

export const ContactFields = ({ contact, onChange }: ContactFieldsProps) => {
    const change = (changes: Partial<IBillingContact>) => onChange({ ...contact, ...changes })

    return (
        <>
            <TextInput id="contact-name" label="Name" value={contact.name} onChange={(name) => change({ name })} />
            <TextInput
                id="contact-company"
                label="Company"
                value={contact.company}
                onChange={(company) => change({ company })}
            />
            <div className="grid grid-cols-2 gap-3">
                <TextInput
                    id="contact-phone"
                    label="Phone"
                    type="tel"
                    value={contact.phone}
                    onChange={(phone) => change({ phone })}
                />
                <TextInput
                    id="contact-email"
                    label="Email"
                    type="email"
                    value={contact.email}
                    onChange={(email) => change({ email })}
                />
            </div>
            <TextArea
                id="contact-address"
                label="Address"
                value={contact.address}
                onChange={(address) => change({ address })}
            />
        </>
    )
}
