import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, runTransaction, serverTimestamp, updateDoc, type DocumentData } from 'firebase/firestore'
import { db } from '../firebase/config'
import { workItemFromDoc } from './firestore'
import { toDay } from './invoices'
import type { IWorkInput, IWorkItem, IWorkMove, WorkActor } from '../types'

const COLLECTION = 'workItems'

/** What may be edited: everything typed in but the kind, which is fixed. */
const editable = (input: IWorkInput) => ({
    title: input.title.trim(),
    project: input.project.trim(),
    details: input.details.trim(),
    link: input.link.trim(),
    severity: input.severity,
    version: input.version.trim(),
    rollback: input.rollback.trim(),
    assignee: input.assignee,
    assigneeName: input.assigneeName,
})

/** Every item, newest first. */
export const loadWork = async (): Promise<IWorkItem[]> => {
    const snapshot = await getDocs(query(collection(db, COLLECTION), orderBy('createdAt', 'desc')))
    return snapshot.docs.map(workItemFromDoc)
}

export const createWork = async (input: IWorkInput, staff: WorkActor): Promise<void> => {
    await addDoc(collection(db, COLLECTION), {
        ...editable(input),
        kind: input.kind,
        status: 'todo',
        note: '',
        decidedBy: '',
        releasedOn: '',
        createdBy: staff.email,
        createdByName: staff.name,
        createdAt: serverTimestamp(),
    })
}

export const updateWork = async (itemId: string, input: IWorkInput): Promise<void> => {
    await updateDoc(doc(db, COLLECTION, itemId), editable(input))
}

// The rules refuse a note or a name on a step that decides nothing.
const changesFor = (item: IWorkItem, move: IWorkMove, staff: WorkActor, note: string) => {
    const { status: from } = item
    if (from === 'approved' && move.to === 'done') return { status: move.to, releasedOn: toDay(new Date()) }

    const isDecision = from === 'review' ? move.to !== 'doing' : from === 'approved' || from === 'done'
    if (!isDecision) return { status: move.to }

    const decision = { status: move.to, note: note.trim(), decidedBy: staff.email }
    return from === 'done' ? { ...decision, releasedOn: '' } : decision
}

// QA failing a task or bug is counted. Read from the saved item, since the count
// on screen may be old and the rules allow exactly one more.
const sendBackCount = (saved: DocumentData, move: IWorkMove, staff: WorkActor) => {
    const isQaFail =
        staff.role === 'qa' && saved.status === 'review' && move.to === 'todo' && ['task', 'bug'].includes(saved.kind)
    return isQaFail ? { sentBack: (saved.sentBack ?? 0) + 1 } : {}
}

export const moveWork = async (item: IWorkItem, move: IWorkMove, staff: WorkActor, note: string): Promise<void> => {
    const itemRef = doc(db, COLLECTION, item.id)
    await runTransaction(db, async (transaction) => {
        // Someone may have moved it since it was loaded, and the same change
        // could then be a different step from the one that was pressed.
        const saved = await transaction.get(itemRef)
        if (!saved.exists() || saved.data().status !== item.status) throw new Error('The item has changed')
        transaction.update(itemRef, {
            ...changesFor(item, move, staff, note),
            ...sendBackCount(saved.data(), move, staff),
        })
    })
}

export const deleteWork = async (itemId: string): Promise<void> => {
    await deleteDoc(doc(db, COLLECTION, itemId))
}
