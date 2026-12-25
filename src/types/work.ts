import type { StaffMember } from './staff'

export type WorkKind = 'task' | 'bug' | 'design' | 'release'

/** `approved` is only for releases: the owner said yes, and it isn't live yet. */
export type WorkStatus = 'todo' | 'doing' | 'review' | 'approved' | 'done'

/** Empty for everything but bugs. */
export type WorkSeverity = '' | 'minor' | 'major' | 'blocker'

export interface IWorkInput {
  kind: WorkKind
  title: string
  /** The project's name as typed, or empty. */
  project: string
  /** What to do; for a bug, the steps, what was expected and what happened. */
  details: string
  /** `https://` address of the design, pull request or release, or empty. */
  link: string
  severity: WorkSeverity
  /** Releases only, otherwise empty. */
  version: string
  /** Releases only: how to go back. */
  rollback: string
  /** Staff email, or empty while nobody has it. */
  assignee: string
  assigneeName: string
}

export interface IWorkItem extends IWorkInput {
  id: string
  status: WorkStatus
  /** Why it was last sent back, or what was said when it passed. */
  note: string
  /** Email of whoever last passed, approved, sent back or reopened it. */
  decidedBy: string
  /** Calendar date a release went live, `yyyy-mm-dd`, or empty. */
  releasedOn: string
  createdBy: string
  createdByName: string
  createdAt: string
  /** Times QA failed it. */
  sentBack: number
}

/** Who is acting. */
export type WorkActor = Pick<StaffMember, 'email' | 'name' | 'role'>

/** A step someone may take with an item now. */
export interface IWorkMove {
  to: WorkStatus
  label: string
  needsNote: boolean
}
