import { collection, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase/config'
import { staffMemberFromDoc } from '../lib/firestore'
import { useFirestoreCollection } from '../lib/useFirestoreCollection'

/** Everyone on the staff list; null while loading. The rules allow it for few roles. */
export const useStaffList = () => {
    const { data: staff } = useFirestoreCollection(
        () => query(collection(db, 'staff'), orderBy('createdAt', 'desc')),
        staffMemberFromDoc,
    )

    return staff
}
