import type { DocumentData, DocumentSnapshot, QuerySnapshot } from 'firebase/firestore'
import type { BankDetails, Engagement } from '../../types'

// What getDoc resolves with for settings/bankDetails: pass null for a
// business that hasn't set up a bank account yet.
export const bankDetailsSnapshot = (bankDetails: BankDetails | null) =>
    ({
        id: 'bankDetails',
        exists: () => bankDetails !== null,
        data: () => (bankDetails ? { ...bankDetails } : undefined),
    }) as unknown as DocumentSnapshot<DocumentData>

// What getDocs resolves with for an engagements query. The id lives on the
// snapshot, not in the document data, the same as Firestore.
export const engagementsSnapshot = (engagements: Engagement[]) =>
    ({
        docs: engagements.map(({ id, ...data }) => ({ id, data: () => ({ ...data }) })),
    }) as unknown as QuerySnapshot<DocumentData>
