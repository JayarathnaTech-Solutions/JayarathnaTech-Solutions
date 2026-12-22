import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config'
import type { IBillingContact } from '../types'

const trimmed = ({ name, company, phone, email, address }: IBillingContact): IBillingContact => ({
    name: name.trim(),
    company: company.trim(),
    phone: phone.trim(),
    email: email.trim(),
    address: address.trim(),
})

/** Adds the customer, or updates it when `customerId` is given. */
export const saveCustomer = async (contact: IBillingContact, customerId: string | null) => {
    if (customerId) {
        await updateDoc(doc(db, 'customers', customerId), { ...trimmed(contact) })
        return
    }
    await addDoc(collection(db, 'customers'), { ...trimmed(contact), createdAt: serverTimestamp() })
}
