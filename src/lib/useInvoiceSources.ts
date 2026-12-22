import { collection, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase/config'
import { customerFromDoc, quoteFromDoc } from './firestore'
import { useFirestoreCollection } from './useFirestoreCollection'
import type { IInvoiceSources } from '../types'

/** Customers and live quotes an invoice can be filled in from. */
export const useInvoiceSources = (): IInvoiceSources => {
    const { data: customers } = useFirestoreCollection(
        () => query(collection(db, 'customers'), orderBy('createdAt', 'desc')),
        customerFromDoc,
    )
    const { data: quotes } = useFirestoreCollection(
        () => query(collection(db, 'quotes'), orderBy('createdAt', 'desc')),
        quoteFromDoc,
    )

    return {
        customers: customers ?? [],
        quotes: (quotes ?? []).filter((quote) => quote.status === 'sent' || quote.status === 'accepted'),
    }
}
