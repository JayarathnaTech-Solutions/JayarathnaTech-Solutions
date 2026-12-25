// What the Work page offers. `firestore.rules` enforces the same table, so
// change both together.
import type { IWorkItem, IWorkMove, StaffRole, WorkActor, WorkKind, WorkStatus } from '../types'

export const WORK_ROLES: StaffRole[] = ['admin', 'ceo', 'uiux', 'developer', 'qa']

export const canAssignWork = (role: StaffRole): boolean => role === 'admin' || role === 'ceo'

export const canDeleteWork = (role: StaffRole): boolean => role === 'admin'

/** Its content only; who does it is `canAssignWork`'s. */
export const canEditWork = (item: IWorkItem, staff: WorkActor): boolean =>
    WORK_ROLES.includes(staff.role) &&
    (item.status === 'todo' || item.status === 'doing') &&
    (item.assignee === staff.email || item.createdBy === staff.email || canAssignWork(staff.role))

interface IStepRule {
    from: WorkStatus
    to: WorkStatus
    kinds: WorkKind[]
    who: 'worker' | 'tester' | 'owner'
    label: string
    needsNote?: boolean
}

const all: WorkKind[] = ['task', 'bug', 'design', 'release']
const tested: WorkKind[] = ['task', 'bug']
const approved: WorkKind[] = ['design', 'release']

const steps: IStepRule[] = [
    { from: 'todo', to: 'doing', kinds: all, who: 'worker', label: 'Start' },
    { from: 'doing', to: 'todo', kinds: all, who: 'worker', label: 'Stop' },
    { from: 'doing', to: 'review', kinds: tested, who: 'worker', label: 'Send for testing' },
    { from: 'doing', to: 'review', kinds: approved, who: 'worker', label: 'Send for approval' },
    { from: 'review', to: 'doing', kinds: all, who: 'worker', label: 'Take back' },
    { from: 'review', to: 'done', kinds: tested, who: 'tester', label: 'Pass' },
    { from: 'review', to: 'todo', kinds: tested, who: 'tester', label: 'Fail', needsNote: true },
    { from: 'review', to: 'done', kinds: ['design'], who: 'owner', label: 'Approve' },
    { from: 'review', to: 'approved', kinds: ['release'], who: 'owner', label: 'Approve' },
    { from: 'review', to: 'todo', kinds: approved, who: 'owner', label: 'Send back', needsNote: true },
    { from: 'approved', to: 'done', kinds: ['release'], who: 'worker', label: 'Mark as live' },
    { from: 'approved', to: 'todo', kinds: ['release'], who: 'owner', label: 'Withdraw approval', needsNote: true },
    { from: 'done', to: 'todo', kinds: tested, who: 'tester', label: 'Reopen', needsNote: true },
    { from: 'done', to: 'todo', kinds: approved, who: 'owner', label: 'Reopen', needsNote: true },
]

const isAllowed = (who: IStepRule['who'], item: IWorkItem, staff: WorkActor): boolean => {
    if (who === 'owner') return staff.role === 'admin'
    if (who === 'tester') return staff.role === 'qa' || canAssignWork(staff.role)
    return item.assignee === staff.email || canAssignWork(staff.role)
}

export const workMoves = (item: IWorkItem, staff: WorkActor): IWorkMove[] => {
    if (!WORK_ROLES.includes(staff.role)) return []

    return steps
        .filter((step) => step.from === item.status && step.kinds.includes(item.kind) && isAllowed(step.who, item, staff))
        .map(({ to, label, needsNote = false }) => ({ to, label, needsNote }))
}

/** Theirs to do now: assigned to them, or waiting for the decision their role makes. */
export const isMine = (item: IWorkItem, staff: WorkActor): boolean => {
    if (item.assignee === staff.email) return true
    if (item.status !== 'review') return false
    return tested.includes(item.kind) ? staff.role === 'qa' : staff.role === 'admin'
}

export const openWorkCounts = (items: IWorkItem[]): Record<string, number> => {
    const counts: Record<string, number> = {}
    for (const { assignee, status } of items) {
        if (assignee && status !== 'done') counts[assignee] = (counts[assignee] ?? 0) + 1
    }
    return counts
}
