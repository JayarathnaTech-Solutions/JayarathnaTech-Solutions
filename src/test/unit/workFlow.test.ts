import { describe, expect, it } from '@jest/globals'
import { canAssignWork, canDeleteWork, canEditWork, isMine, openWorkCounts, WORK_ROLES, workMoves } from '../../lib/workFlow'
import type { IWorkItem, StaffRole, WorkActor, WorkKind, WorkStatus } from '../../types'

const buildItem = (overrides: Partial<IWorkItem> = {}): IWorkItem => ({
    id: 'w1',
    kind: 'task',
    title: 'Build the page',
    project: '',
    details: '',
    link: '',
    severity: '',
    version: '',
    rollback: '',
    assignee: 'worker@example.com',
    assigneeName: 'Worker',
    status: 'todo',
    note: '',
    decidedBy: '',
    releasedOn: '',
    createdBy: 'creator@example.com',
    createdByName: 'Creator',
    createdAt: '2026-12-01T00:00:00.000Z',
    sentBack: 0,
    ...overrides,
})

const actor = (role: StaffRole, email = `${role}@example.com`): WorkActor => ({ email, name: role, role })
const worker = actor('developer', 'worker@example.com')
const creator = actor('uiux', 'creator@example.com')

const labels = (kind: WorkKind, status: WorkStatus, staff: WorkActor) =>
    workMoves(buildItem({ kind, status }), staff).map((move) => move.label)

describe('who may do what', () => {
    it.each<[StaffRole, boolean]>([['admin', true], ['ceo', true], ['developer', false], ['qa', false], ['hr', false]])(
        'canAssignWork(%s) is %s',
        (role, expected) => {
            expect(canAssignWork(role)).toBe(expected)
        },
    )

    it.each<[StaffRole, boolean]>([['admin', true], ['ceo', false], ['developer', false]])(
        'canDeleteWork(%s) is %s',
        (role, expected) => {
            expect(canDeleteWork(role)).toBe(expected)
        },
    )

    it('gives work to admin, ceo, uiux, developer and qa', () => {
        expect(WORK_ROLES).toEqual(['admin', 'ceo', 'uiux', 'developer', 'qa'])
    })
})

describe('canEditWork', () => {
    it.each([
        ['the assignee', worker],
        ['the creator', creator],
        ['admin', actor('admin')],
        ['the ceo', actor('ceo')],
    ])('lets %s edit a to do item', (_who, staff) => {
        expect(canEditWork(buildItem(), staff)).toBe(true)
    })

    it.each([
        ['another developer', actor('developer')],
        ['qa', actor('qa')],
        ['an assignee who now has no work role', actor('hr', 'worker@example.com')],
    ])('stops %s', (_who, staff) => {
        expect(canEditWork(buildItem(), staff)).toBe(false)
    })

    it.each<[WorkStatus, boolean]>([['doing', true], ['review', false], ['approved', false], ['done', false]])(
        'while %s is %s',
        (status, expected) => {
            expect(canEditWork(buildItem({ status }), actor('admin'))).toBe(expected)
        },
    )
})

describe('workMoves', () => {
    it.each<[WorkKind, WorkStatus, WorkActor, string[]]>([
        ['task', 'todo', worker, ['Start']],
        ['task', 'doing', worker, ['Stop', 'Send for testing']],
        ['bug', 'doing', worker, ['Stop', 'Send for testing']],
        ['design', 'doing', worker, ['Stop', 'Send for approval']],
        ['release', 'doing', worker, ['Stop', 'Send for approval']],
        ['task', 'review', worker, ['Take back']],
        ['task', 'review', actor('qa'), ['Pass', 'Fail']],
        ['bug', 'review', actor('ceo'), ['Take back', 'Pass', 'Fail']],
        ['design', 'review', actor('admin'), ['Take back', 'Approve', 'Send back']],
        ['design', 'review', actor('ceo'), ['Take back']],
        ['design', 'review', actor('qa'), []],
        ['release', 'review', actor('admin'), ['Take back', 'Approve', 'Send back']],
        ['release', 'approved', worker, ['Mark as live']],
        ['release', 'approved', actor('admin'), ['Mark as live', 'Withdraw approval']],
        ['release', 'approved', actor('ceo'), ['Mark as live']],
        ['task', 'done', actor('qa'), ['Reopen']],
        ['task', 'done', worker, []],
        ['design', 'done', actor('ceo'), []],
        ['release', 'done', actor('admin'), ['Reopen']],
        ['task', 'todo', actor('developer'), []],
        ['task', 'todo', actor('hr', 'worker@example.com'), []],
    ])('offers for a %s that is %s', (kind, status, staff, expected) => {
        expect(labels(kind, status, staff)).toEqual(expected)
    })

    it('leads a release approval to approved and a design approval to done', () => {
        const targets = (kind: WorkKind) =>
            workMoves(buildItem({ kind, status: 'review' }), actor('admin')).map((move) => move.to)

        expect([targets('release'), targets('design')]).toEqual([
            ['doing', 'approved', 'todo'],
            ['doing', 'done', 'todo'],
        ])
    })

    it('asks for a note only when sending back', () => {
        const moves = workMoves(buildItem({ status: 'review' }), actor('ceo'))

        expect(moves.map((move) => move.needsNote)).toEqual([false, false, true])
    })

    it.each<[WorkKind, WorkStatus, string]>([
        ['release', 'approved', 'Withdraw approval'],
        ['design', 'done', 'Reopen'],
        ['task', 'done', 'Reopen'],
    ])('asks for a note to undo a %s that is %s', (kind, status, label) => {
        const moves = workMoves(buildItem({ kind, status }), actor('admin'))

        expect(moves.find((move) => move.label === label)?.needsNote).toBe(true)
    })
})

describe('isMine', () => {
    it.each<[string, Partial<IWorkItem>, WorkActor, boolean]>([
        ['what is assigned to them', {}, worker, true],
        ['someone else’s item', {}, actor('developer'), false],
        ['a task waiting for testing, for qa', { status: 'review' }, actor('qa'), true],
        ['a bug waiting for testing, for qa', { kind: 'bug', status: 'review' }, actor('qa'), true],
        ['a task not ready for testing, for qa', { status: 'doing' }, actor('qa'), false],
        ['a design waiting for approval, for qa', { kind: 'design', status: 'review' }, actor('qa'), false],
        ['a design waiting for approval, for the owner', { kind: 'design', status: 'review' }, actor('admin'), true],
        ['a release waiting for approval, for the owner', { kind: 'release', status: 'review' }, actor('admin'), true],
        ['a task waiting for testing, for the owner', { status: 'review' }, actor('admin'), false],
        ['a release waiting for approval, for the ceo', { kind: 'release', status: 'review' }, actor('ceo'), false],
    ])('for %s', (_case, item, staff, expected) => {
        expect(isMine(buildItem(item), staff)).toBe(expected)
    })
})

describe('openWorkCounts', () => {
    it('counts nothing for no items', () => {
        expect(openWorkCounts([])).toEqual({})
    })

    it('counts items not done, per assignee, leaving out unassigned ones', () => {
        const items = [
            buildItem({ assignee: 'a@example.com' }),
            buildItem({ assignee: 'a@example.com', status: 'approved' }),
            buildItem({ assignee: 'a@example.com', status: 'done' }),
            buildItem({ assignee: 'b@example.com', status: 'review' }),
            buildItem({ assignee: '' }),
        ]

        expect(openWorkCounts(items)).toEqual({ 'a@example.com': 2, 'b@example.com': 1 })
    })
})
