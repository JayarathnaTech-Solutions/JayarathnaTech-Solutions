import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config'
import { agreementFromDoc } from './firestore'
import { toDay } from './invoices'
import type { IAgreement, IAgreementInput } from '../types'

const COLLECTION = 'agreements'

/** Every saved agreement, newest first. */
export const loadAgreements = async (): Promise<IAgreement[]> => {
    const snapshot = await getDocs(query(collection(db, COLLECTION), orderBy('createdAt', 'desc')))
    return snapshot.docs.map(agreementFromDoc)
}

/** Adds the agreement, or updates it when `agreementId` is given. */
export const saveAgreement = async (input: IAgreementInput, agreementId: string | null) => {
    const data = {
        clientName: input.clientName.trim(),
        clientAddress: input.clientAddress.trim(),
        clientNic: input.clientNic.trim(),
        effectiveDate: input.effectiveDate,
        splitPayment: input.splitPayment,
        signedOn: toDay(new Date()),
    }

    if (agreementId) {
        await updateDoc(doc(db, COLLECTION, agreementId), data)
        return
    }
    await addDoc(collection(db, COLLECTION), { ...data, createdAt: serverTimestamp() })
}

export const deleteAgreement = (agreementId: string) => deleteDoc(doc(db, COLLECTION, agreementId))
