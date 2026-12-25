import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'

const PEOPLE = {
    admin: 'admin@example.com',
    ceo: 'ceo@example.com',
    uiux: 'uiux@example.com',
    developer: 'dev@example.com',
    qa: 'qa@example.com',
    hr: 'hr@example.com',
    finance: 'finance@example.com',
    editor: 'editor@example.com',
    intern: 'intern@example.com',
}
// A second developer: neither the creator nor the assignee of the seeded item.
const OTHER_EMAIL = 'other@example.com'

type Who = keyof typeof PEOPLE | 'other'

let testEnv: RulesTestEnvironment

beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
        projectId: 'demo-jayarathnatech',
        firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    })
})

afterAll(async () => {
    await testEnv.cleanup()
})

afterEach(async () => {
    await testEnv.clearFirestore()
})

beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        for (const [role, email] of Object.entries(PEOPLE)) {
            await setDoc(doc(db, 'staff', email), { email, name: role, role })
        }
        await setDoc(doc(db, 'staff', OTHER_EMAIL), { email: OTHER_EMAIL, name: 'other', role: 'developer' })
    })
})

const emailOf = (who: Who) => (who === 'other' ? OTHER_EMAIL : PEOPLE[who])

const as = (who: Who, isVerified = true) =>
    testEnv
        .authenticatedContext(emailOf(who), { email: emailOf(who), email_verified: isVerified })
        .firestore()

// Made by the uiux designer, assigned to the developer.
const item = (overrides: Record<string, unknown> = {}) => ({
    kind: 'task',
    title: 'Build the page',
    project: '',
    details: '',
    link: '',
    severity: '',
    version: '',
    rollback: '',
    assignee: PEOPLE.developer,
    assigneeName: 'developer',
    status: 'todo',
    note: '',
    decidedBy: '',
    releasedOn: '',
    createdBy: PEOPLE.uiux,
    createdByName: 'uiux',
    createdAt: new Date('2026-12-01'),
    ...overrides,
})

const seed = (overrides: Record<string, unknown> = {}) =>
    testEnv.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), 'workItems', 'w1'), item(overrides)))

const newItem = (who: Who, overrides: Record<string, unknown> = {}) =>
    item({
        assignee: '',
        assigneeName: '',
        createdBy: emailOf(who),
        createdByName: who,
        createdAt: serverTimestamp(),
        ...overrides,
    })

const create = (who: Who, data: Record<string, unknown>) => setDoc(doc(as(who), 'workItems', 'new'), data)
const change = (who: Who, data: Record<string, unknown>) => updateDoc(doc(as(who), 'workItems', 'w1'), data)

const adders = ['admin', 'ceo', 'uiux', 'developer', 'qa'] as const
const nonAdders = ['hr', 'finance', 'editor', 'intern'] as const

describe('reading work', () => {
    it.each([...adders, 'hr'] as const)('is allowed for %s', async (who) => {
        await assertSucceeds(getDocs(collection(as(who), 'workItems')))
    })

    it.each(['finance', 'editor', 'intern'] as const)('is refused for %s', async (who) => {
        await seed()

        await assertFails(getDoc(doc(as(who), 'workItems', 'w1')))
    })

    it('is refused for a visitor', async () => {
        await assertFails(getDocs(collection(testEnv.unauthenticatedContext().firestore(), 'workItems')))
    })

    it('is refused for an unverified email', async () => {
        await assertFails(getDocs(collection(as('developer', false), 'workItems')))
    })

    it('is refused for someone never invited', async () => {
        const db = testEnv
            .authenticatedContext('x', { email: 'x@example.com', email_verified: true })
            .firestore()

        await assertFails(getDocs(collection(db, 'workItems')))
    })
})

describe('adding work', () => {
    it.each(adders)('is allowed for %s', async (who) => {
        await assertSucceeds(create(who, newItem(who)))
    })

    it.each(nonAdders)('is refused for %s', async (who) => {
        await assertFails(create(who, newItem(who)))
    })

    it('is refused for an unverified email', async () => {
        await assertFails(setDoc(doc(as('developer', false), 'workItems', 'new'), newItem('developer')))
    })

    it.each(['task', 'bug', 'design', 'release'])('accepts a %s', async (kind) => {
        await assertSucceeds(create('developer', newItem('developer', { kind })))
    })

    it.each(['admin', 'ceo'] as const)('lets %s choose anyone', async (who) => {
        await assertSucceeds(create(who, newItem(who, { assignee: PEOPLE.qa, assigneeName: 'qa' })))
    })

    it('lets a developer take it themselves', async () => {
        await assertSucceeds(
            create('developer', newItem('developer', { assignee: PEOPLE.developer, assigneeName: 'developer' })),
        )
    })

    it.each(['uiux', 'developer', 'qa'] as const)('stops %s choosing someone else', async (who) => {
        await assertFails(create(who, newItem(who, { assignee: OTHER_EMAIL, assigneeName: 'other' })))
    })

    it('stops a developer naming someone else beside their own email', async () => {
        await assertFails(
            create('developer', newItem('developer', { assignee: PEOPLE.developer, assigneeName: 'qa' })),
        )
    })

    it('accepts every field at its longest', async () => {
        await assertSucceeds(
            create(
                'developer',
                newItem('developer', {
                    kind: 'release',
                    title: 'a'.repeat(200),
                    project: 'a'.repeat(200),
                    details: 'a'.repeat(4000),
                    link: `https://${'a'.repeat(492)}`,
                    version: 'a'.repeat(50),
                    rollback: 'a'.repeat(1000),
                }),
            ),
        )
    })

    it.each([
        ['an empty title', { title: '' }],
        ['a long title', { title: 'a'.repeat(201) }],
        ['a long project', { project: 'a'.repeat(201) }],
        ['long details', { details: 'a'.repeat(4001) }],
        ['a long link', { link: `https://${'a'.repeat(493)}` }],
        ['a link that is not https', { link: 'javascript:alert(1)' }],
        ['a long version', { kind: 'release', version: 'a'.repeat(51) }],
        ['a long rollback', { kind: 'release', rollback: 'a'.repeat(1001) }],
        ['a version on a task', { version: '1.0' }],
        ['a rollback on a task', { rollback: 'undo' }],
        ['a severity on a task', { severity: 'major' }],
        ['an unknown severity', { kind: 'bug', severity: 'huge' }],
        ['an unknown kind', { kind: 'chore' }],
        ['a number for a title', { title: 5 }],
        ['a status other than todo', { status: 'doing' }],
        ['a note', { note: 'x' }],
        ['a decision', { decidedBy: PEOPLE.admin }],
        ['a release day', { releasedOn: '2026-12-26' }],
        ['someone else as creator', { createdBy: PEOPLE.admin }],
        ['someone else’s name', { createdByName: 'admin' }],
        ['a made-up time', { createdAt: new Date('2020-01-01') }],
        ['an extra field', { priority: 1 }],
    ])('refuses %s', async (_what, overrides) => {
        await assertFails(create('developer', newItem('developer', overrides)))
    })

    it('refuses a long assignee name', async () => {
        await assertFails(create('admin', newItem('admin', { assignee: PEOPLE.qa, assigneeName: 'a'.repeat(201) })))
    })

    it('refuses a missing field', async () => {
        const data: Record<string, unknown> = newItem('developer')
        delete data.details

        await assertFails(create('developer', data))
    })
})

describe('editing work', () => {
    it.each(['developer', 'uiux', 'admin', 'ceo'] as const)('is allowed for %s while to do', async (who) => {
        await seed()

        await assertSucceeds(change(who, { title: 'New title' }))
    })

    it('is allowed while being done', async () => {
        await seed({ status: 'doing' })

        await assertSucceeds(change('developer', { details: 'more', link: 'https://example.com/pr/1' }))
    })

    it.each(['other', 'qa', 'hr', 'finance', 'editor', 'intern'] as const)('is refused for %s', async (who) => {
        await seed()

        await assertFails(change(who, { title: 'New title' }))
    })

    it('is refused for an unverified email', async () => {
        await seed()

        await assertFails(updateDoc(doc(as('developer', false), 'workItems', 'w1'), { title: 'x' }))
    })

    it.each(['review', 'approved', 'done'])('refuses a worker changing content while %s', async (status) => {
        await seed({ kind: 'release', status })

        await assertFails(change('developer', { link: 'https://example.com/other' }))
    })

    it('refuses admin changing content after approval', async () => {
        await seed({ kind: 'release', status: 'approved' })

        await assertFails(change('admin', { version: '2' }))
    })

    it.each([
        ['an empty title', { title: '' }],
        ['a bad link', { link: 'http://example.com' }],
        ['a severity on a task', { severity: 'minor' }],
        ['an extra field', { priority: 1 }],
        ['a new kind', { kind: 'bug' }],
        ['a new creator', { createdBy: PEOPLE.developer }],
        ['a new creator name', { createdByName: 'developer' }],
        ['a new creation time', { createdAt: new Date() }],
        ['a note', { note: 'x' }],
        ['a decision', { decidedBy: PEOPLE.developer }],
        ['a release day', { releasedOn: '2026-12-26' }],
    ])('refuses %s', async (_what, data) => {
        await seed()

        await assertFails(change('developer', data))
    })

    it.each(['admin', 'ceo'] as const)('lets %s give it to someone else in review', async (who) => {
        await seed({ status: 'review' })

        await assertSucceeds(change(who, { assignee: PEOPLE.qa, assigneeName: 'qa' }))
    })

    it('stops reassigning once done', async () => {
        await seed({ status: 'done' })

        await assertFails(change('admin', { assignee: PEOPLE.qa, assigneeName: 'qa' }))
    })

    it('stops the assignee handing it on', async () => {
        await seed()

        await assertFails(change('developer', { assignee: OTHER_EMAIL, assigneeName: 'other' }))
    })
})

interface IStep {
    from: string
    to: string
    kinds: string[]
    who: Who[]
    refused: Who[]
    decides?: 'optional' | 'required'
}

const all = ['task', 'bug', 'design', 'release']
const checked = ['task', 'bug']
const approved = ['design', 'release']
const workers: Who[] = ['developer', 'admin', 'ceo']
const notWorkers: Who[] = ['other', 'uiux', 'qa', 'hr', 'finance']
const testers: Who[] = ['qa', 'admin', 'ceo']
const notTesters: Who[] = ['developer', 'uiux', 'hr']
const owner: Who[] = ['admin']
const notOwner: Who[] = ['ceo', 'qa', 'developer', 'uiux', 'hr']

const table: IStep[] = [
    { from: 'todo', to: 'doing', kinds: all, who: workers, refused: notWorkers },
    { from: 'doing', to: 'todo', kinds: all, who: workers, refused: notWorkers },
    { from: 'doing', to: 'review', kinds: all, who: workers, refused: notWorkers },
    { from: 'review', to: 'doing', kinds: all, who: workers, refused: notWorkers },
    { from: 'review', to: 'done', kinds: checked, who: testers, refused: notTesters, decides: 'optional' },
    { from: 'review', to: 'todo', kinds: checked, who: testers, refused: notTesters, decides: 'required' },
    { from: 'review', to: 'done', kinds: ['design'], who: owner, refused: notOwner, decides: 'optional' },
    { from: 'review', to: 'approved', kinds: ['release'], who: owner, refused: notOwner, decides: 'optional' },
    { from: 'review', to: 'todo', kinds: approved, who: owner, refused: notOwner, decides: 'required' },
    { from: 'approved', to: 'done', kinds: ['release'], who: workers, refused: notWorkers },
    { from: 'approved', to: 'todo', kinds: ['release'], who: owner, refused: notOwner, decides: 'required' },
    { from: 'done', to: 'todo', kinds: checked, who: testers, refused: notTesters, decides: 'required' },
    { from: 'done', to: 'todo', kinds: approved, who: owner, refused: notOwner, decides: 'required' },
]

// What the app writes for a step, and what was there before it.
const stepData = (step: IStep, who: Who) => {
    if (step.decides) {
        return {
            status: step.to,
            note: 'Because',
            decidedBy: emailOf(who),
            ...(step.from === 'done' ? { releasedOn: '' } : {}),
            // QA's fail is counted.
            ...(who === 'qa' && step.from === 'review' && step.to === 'todo' ? { sentBack: 1 } : {}),
        }
    }
    return { status: step.to, ...(step.from === 'approved' ? { releasedOn: '2026-12-26' } : {}) }
}

const rows = table.flatMap((step) => step.kinds.map((kind) => ({ ...step, kind })))

describe.each(rows)('moving a $kind from $from to $to', (step) => {
    const before = {
        kind: step.kind,
        status: step.from,
        releasedOn: step.from === 'done' && step.kind === 'release' ? '2026-12-01' : '',
    }

    it.each(step.who)('is allowed for %s', async (who) => {
        await seed(before)

        await assertSucceeds(change(who, stepData(step, who)))
    })

    it.each(step.refused)('is refused for %s', async (who) => {
        await seed(before)

        await assertFails(change(who, stepData(step, who)))
    })

    it('cannot change the content in the same write', async () => {
        const who = step.who[0]
        await seed(before)

        await assertFails(change(who, { ...stepData(step, who), title: 'Swapped' }))
    })
})

describe('moves outside the table', () => {
    it.each([
        ['task', 'todo', 'review'],
        ['task', 'todo', 'done'],
        ['task', 'doing', 'done'],
        ['task', 'review', 'approved'],
        ['design', 'review', 'approved'],
        ['release', 'review', 'done'],
        ['release', 'approved', 'review'],
        ['release', 'approved', 'doing'],
        ['task', 'done', 'doing'],
        ['task', 'todo', 'lost'],
    ])('refuses a %s going from %s to %s, even for admin', async (kind, from, to) => {
        await seed({ kind, status: from })

        await assertFails(change('admin', { status: to, note: 'Because', decidedBy: PEOPLE.admin }))
    })
})

describe('what a move writes', () => {
    it.each(['review', 'done'])('needs a reason to send back from %s', async (status) => {
        await seed({ status })

        await assertFails(change('admin', { status: 'todo', note: '   ', decidedBy: PEOPLE.admin }))
    })

    it('lets a pass go without a note', async () => {
        await seed({ status: 'review' })

        await assertSucceeds(change('qa', { status: 'done', note: '', decidedBy: PEOPLE.qa }))
    })

    it('refuses a long note', async () => {
        await seed({ status: 'review' })

        await assertFails(change('qa', { status: 'todo', note: 'a'.repeat(1001), decidedBy: PEOPLE.qa, sentBack: 1 }))
    })

    it('refuses a decision in someone else’s name', async () => {
        await seed({ status: 'review' })

        await assertFails(change('qa', { status: 'done', note: '', decidedBy: PEOPLE.admin }))
    })

    it('refuses a decision with nobody named', async () => {
        await seed({ status: 'review' })

        await assertFails(change('qa', { status: 'done' }))
    })

    it('refuses rewriting the note on a move that decides nothing', async () => {
        await seed({ note: 'Fix the colour' })

        await assertFails(change('developer', { status: 'doing', note: '' }))
    })

    it('refuses signing a move that decides nothing', async () => {
        await seed()

        await assertFails(change('developer', { status: 'doing', decidedBy: PEOPLE.admin }))
    })

    it.each(['', '26/12/2026'])('refuses going live with the day "%s"', async (releasedOn) => {
        await seed({ kind: 'release', status: 'approved' })

        await assertFails(change('developer', { status: 'done', releasedOn }))
    })

    it('refuses a release day on another move', async () => {
        await seed()

        await assertFails(change('developer', { status: 'doing', releasedOn: '2026-12-26' }))
    })

    it('empties the release day when reopened', async () => {
        await seed({ kind: 'release', status: 'done', releasedOn: '2026-12-01' })

        await assertFails(change('admin', { status: 'todo', note: 'Broken', decidedBy: PEOPLE.admin }))
    })

    it('refuses a move by an unverified email', async () => {
        await seed()

        await assertFails(updateDoc(doc(as('developer', false), 'workItems', 'w1'), { status: 'doing' }))
    })
})

describe('deleting work', () => {
    it('is allowed for admin', async () => {
        await seed()

        await assertSucceeds(deleteDoc(doc(as('admin'), 'workItems', 'w1')))
    })

    it.each(['ceo', 'uiux', 'developer', 'qa', 'hr', 'finance'] as const)('is refused for %s', async (who) => {
        await seed()

        await assertFails(deleteDoc(doc(as(who), 'workItems', 'w1')))
    })
})

// How often QA has sent an item back: the AI team view's one quality figure.
describe('counting what QA sends back', () => {
    const fail = (who: Who, sentBack?: unknown) =>
        change(who, {
            status: 'todo',
            note: 'Because',
            decidedBy: emailOf(who),
            ...(sentBack === undefined ? {} : { sentBack }),
        })

    it.each(checked)('starts at one on a %s without the field', async (kind) => {
        await seed({ kind, status: 'review' })

        await assertSucceeds(fail('qa', 1))
    })

    it('goes up by one from what is there', async () => {
        await seed({ status: 'review', sentBack: 2 })

        await assertSucceeds(fail('qa', 3))
    })

    it.each([
        ['is left out', undefined],
        ['stays', 2],
        ['jumps by two', 4],
        ['goes down', 1],
        ['is text', '3'],
    ])('refuses a QA fail where it %s', async (_what, sentBack) => {
        await seed({ status: 'review', sentBack: 2 })

        await assertFails(fail('qa', sentBack))
    })

    it.each(['admin', 'ceo'] as const)('is not counted when %s fails the item', async (who) => {
        await seed({ status: 'review' })

        await assertFails(fail(who, 1))
    })

    it.each(['admin', 'ceo'] as const)('lets %s fail a counted item without touching it', async (who) => {
        await seed({ status: 'review', sentBack: 2 })

        await assertSucceeds(fail(who))
    })

    it.each(['design', 'release'])('is refused when a %s is sent back', async (kind) => {
        await seed({ kind, status: 'review' })

        await assertFails(fail('admin', 1))
    })

    it('is refused when QA reopens', async () => {
        await seed({ status: 'done' })

        await assertFails(change('qa', { status: 'todo', note: 'Broke', decidedBy: PEOPLE.qa, sentBack: 1 }))
    })

    it('is refused when QA passes', async () => {
        await seed({ status: 'review' })

        await assertFails(change('qa', { status: 'done', note: '', decidedBy: PEOPLE.qa, sentBack: 1 }))
    })

    it('is refused on a step', async () => {
        await seed()

        await assertFails(change('developer', { status: 'doing', sentBack: 1 }))
    })

    it('is refused on an edit', async () => {
        await seed()

        await assertFails(change('admin', { title: 'New', sentBack: 1 }))
    })

    it('is refused as an edit of its own', async () => {
        await seed({ sentBack: 2 })

        await assertFails(change('admin', { sentBack: 0 }))
    })

    it.each([0, 1])('is refused on a new item as %s', async (sentBack) => {
        await assertFails(create('admin', newItem('admin', { sentBack })))
    })

    it('stays on an item that is then edited', async () => {
        await seed({ sentBack: 2 })

        await assertSucceeds(change('developer', { title: 'New title' }))
    })

    it('stays on an item that then moves', async () => {
        await seed({ sentBack: 2 })

        await assertSucceeds(change('developer', { status: 'doing' }))
    })
})
