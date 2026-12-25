import type { IWorkItem, WorkKind, WorkSeverity } from '../../../types'

export const kindLabels: Record<WorkKind, string> = { task: 'Task', bug: 'Bug', design: 'Design', release: 'Release' }

export const severityLabels: Record<Exclude<WorkSeverity, ''>, string> = { minor: 'Minor', major: 'Major', blocker: 'Blocker' }

export const statusLabel = ({ status, kind }: IWorkItem) => {
    if (status === 'review') return kind === 'design' || kind === 'release' ? 'Waiting for approval' : 'Testing'
    return { todo: 'To do', doing: 'Doing', approved: 'Approved', done: 'Done' }[status]
}
