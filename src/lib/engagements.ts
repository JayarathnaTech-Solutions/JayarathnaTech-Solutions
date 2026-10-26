import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config'
import type { Engagement } from '../types'

export const updateEngagementDetails = (engagementId: string, details: Pick<Engagement, 'title' | 'description'>) =>
    updateDoc(doc(db, 'engagements', engagementId), { ...details, updatedAt: serverTimestamp() })

// Only the engagement document goes. firestore.rules forbids deleting invoices
// and chat messages, so they stay behind, reachable from nowhere but the
// Dashboard's count of receipts awaiting review.
export const deleteEngagement = (engagementId: string) => deleteDoc(doc(db, 'engagements', engagementId))
