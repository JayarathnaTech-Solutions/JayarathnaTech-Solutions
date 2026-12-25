import type { StaffMember } from './staff'
import type { IWorkItem, IWorkMove } from './work'

export interface IWorkCardProps {
    item: IWorkItem
    staff: StaffMember
    /** A step or delete is being saved, so its buttons wait. */
    busy: boolean
    onMove: (move: IWorkMove) => void
    onEdit: () => void
    onDelete: () => void
}

export interface IWorkFormProps {
    /** The item being changed, or null for a new one. */
    item: IWorkItem | null
    staff: StaffMember
    projects: string[]
    onSaved: (assignee: string) => void
    onCancel: () => void
}

export interface IAssigneePickerProps {
    assignee: string
    assigneeName: string
    onChange: (assignee: string, assigneeName: string) => void
}

export interface IWorkNoteFormProps {
    move: IWorkMove
    onSend: (note: string) => Promise<void>
    onCancel: () => void
}
