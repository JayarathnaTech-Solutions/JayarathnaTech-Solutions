import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
    Bytes, Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch,
    type Firestore,
} from 'firebase/firestore'

const CODE = '0123456789abcdef0123456789abcdef'
const OTHER_CODE = 'fedcba9876543210fedcba9876543210'
const PC = 'computerA'
const OTHER_PC = 'computerB'
const ACCOUNT = '0123456789abcdef'
const ADMIN = 'admin@example.com'
const STAFF_ROLES = ['ceo', 'finance', 'editor', 'developer', 'hr', 'qa', 'intern', 'uiux'] as const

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

const inMinutes = (minutes: number) => Timestamp.fromMillis(Date.now() + minutes * 60_000)

type SignInProvider = 'anonymous' | 'password' | 'google.com' | 'custom'

const signedUp = (uid: string, provider: SignInProvider = 'anonymous') =>
    testEnv.authenticatedContext(uid, { firebase: { sign_in_provider: provider, identities: {} } }).firestore() as unknown as Firestore
const staff = (email: string) =>
    testEnv.authenticatedContext(email, { email, email_verified: true }).firestore() as unknown as Firestore
const admin = () => staff(ADMIN)

const codeDoc = (over = {}) => ({ name: 'Office laptop', createdAt: Timestamp.now(), expiresAt: inMinutes(10), ...over })
const computer = (over = {}) => ({
    name: 'Office laptop', code: CODE, system: 'linux', connectedAt: serverTimestamp(), lastSeenAt: Timestamp.now(), version: '1.0.0', ...over,
})
const job = (over = {}) => ({
    agent: 'tharindu', title: 'Write the rules', status: 'working', startedAt: Timestamp.now(), endedAt: null,
    activeSeconds: 12, tokensByDay: { '2026-12-28': 100 }, cacheByDay: {}, model: 'claude', computer: PC, ...over,
})
const packets = (over = {}) => ({
    agent: 'tharindu', updatedAt: Timestamp.now(), packets: [{ id: 'a', size: 1 }],
    totals: { in: { count: 1, size: 1 }, out: { count: 0, size: 0 }, kinds: { file: 1 }, filesRead: 1, filesChanged: 0, skills: [] },
    computer: PC, ...over,
})
const limits = (over = {}) => ({
    fiveHourPercent: 10.5, weeklyPercent: 20, fiveHourResetsAt: inMinutes(60), weeklyResetsAt: inMinutes(600),
    savedAt: Timestamp.now(), account: 'someone@example.com', computer: PC, ...over,
})

const seed = (write: (db: Firestore) => Promise<unknown>) =>
    testEnv.withSecurityRulesDisabled(async (context) => {
        await write(context.firestore() as unknown as Firestore)
    })

beforeEach(() =>
    seed(async (db) => {
        for (const role of ['admin', ...STAFF_ROLES]) {
            const email = `${role}@example.com`
            await setDoc(doc(db, 'staff', email), { email, name: role, role })
        }
        await setDoc(doc(db, 'agentConnectCodes', CODE), codeDoc())
    }),
)

const connect = (db: Firestore, { uid = PC, code = CODE, over = {} } = {}) => {
    const batch = writeBatch(db)
    batch.set(doc(db, 'agentComputers', uid), computer({ code, ...over }))
    batch.delete(doc(db, 'agentConnectCodes', code))
    return batch.commit()
}

const seedComputer = (uid: string) =>
    seed((db) => setDoc(doc(db, 'agentComputers', uid), computer({ connectedAt: Timestamp.now() })))

describe('connect codes', () => {
    it('can be made, opened, listed and deleted by admin', async () => {
        const db = admin()
        await assertSucceeds(setDoc(doc(db, 'agentConnectCodes', OTHER_CODE), codeDoc({ createdAt: serverTimestamp() })))
        await assertSucceeds(getDoc(doc(db, 'agentConnectCodes', OTHER_CODE)))
        await assertSucceeds(getDocs(collection(db, 'agentConnectCodes')))
        await assertSucceeds(deleteDoc(doc(db, 'agentConnectCodes', OTHER_CODE)))
    })

    it.each([
        ['a far expiry', OTHER_CODE, { expiresAt: inMinutes(17) }],
        ['its own creation time', OTHER_CODE, { createdAt: inMinutes(-1) }],
        ['no name', OTHER_CODE, { name: '' }],
        ['a long name', OTHER_CODE, { name: 'x'.repeat(61) }],
        ['an extra field', OTHER_CODE, { extra: 1 }],
        ['a short code', 'abc', {}],
    ])('are refused with %s', async (_, id, over) => {
        await assertFails(setDoc(doc(admin(), 'agentConnectCodes', id), codeDoc({ createdAt: serverTimestamp(), ...over })))
    })

    it('cannot be changed, even by admin', async () => {
        await assertFails(updateDoc(doc(admin(), 'agentConnectCodes', CODE), { name: 'Another' }))
    })

    it.each(STAFF_ROLES)('are closed to %s', async (role) => {
        const db = staff(`${role}@example.com`)
        await assertFails(getDoc(doc(db, 'agentConnectCodes', CODE)))
        await assertFails(getDocs(collection(db, 'agentConnectCodes')))
        await assertFails(setDoc(doc(db, 'agentConnectCodes', OTHER_CODE), codeDoc({ createdAt: serverTimestamp() })))
        await assertFails(deleteDoc(doc(db, 'agentConnectCodes', CODE)))
    })

    it('cannot be read or deleted alone by a computer', async () => {
        await assertFails(getDoc(doc(signedUp(PC), 'agentConnectCodes', CODE)))
        await assertFails(getDocs(collection(signedUp(PC), 'agentConnectCodes')))
        await assertFails(deleteDoc(doc(signedUp(PC), 'agentConnectCodes', CODE)))
    })
})

describe('connecting', () => {
    it('works with a good code', async () => {
        await assertSucceeds(connect(signedUp(PC)))
    })

    it('is refused with an expired code', async () => {
        await seed((db) => setDoc(doc(db, 'agentConnectCodes', CODE), codeDoc({ expiresAt: inMinutes(-1) })))
        await assertFails(connect(signedUp(PC)))
    })

    it('is refused with a missing code', async () => {
        await assertFails(connect(signedUp(PC), { code: OTHER_CODE }))
    })

    it('is refused with a used code', async () => {
        await assertSucceeds(connect(signedUp(PC)))
        await assertFails(connect(signedUp(OTHER_PC), { uid: OTHER_PC }))
    })

    it('is refused without deleting the code', async () => {
        await assertFails(setDoc(doc(signedUp(PC), 'agentComputers', PC), computer()))
    })

    it('cannot use two codes', async () => {
        await seed((db) => setDoc(doc(db, 'agentConnectCodes', OTHER_CODE), codeDoc()))
        const db = signedUp(PC)
        const batch = writeBatch(db)
        batch.set(doc(db, 'agentComputers', PC), computer())
        batch.delete(doc(db, 'agentConnectCodes', CODE))
        batch.delete(doc(db, 'agentConnectCodes', OTHER_CODE))
        await assertFails(batch.commit())
    })

    it.each([
        ['another name', { name: 'Mine' }],
        ['an unknown system', { system: 'bsd' }],
        ['an old connection time', { connectedAt: inMinutes(-5) }],
        ['a text last seen', { lastSeenAt: 'now' }],
        ['a long version', { version: 'x'.repeat(41) }],
        ['an extra field', { extra: true }],
    ])('is refused with %s', async (_, over) => {
        await assertFails(connect(signedUp(PC), { over }))
    })

    it.each<SignInProvider>(['password', 'google.com', 'custom'])('is refused for a %s sign-in', async (provider) => {
        await assertFails(connect(signedUp(PC, provider)))
    })

    it('is refused as another uid', async () => {
        await assertFails(connect(signedUp(PC), { uid: OTHER_PC }))
    })
})

describe('computers', () => {
    beforeEach(() => seedComputer(PC))

    it('can be opened, listed and removed by admin', async () => {
        await assertSucceeds(getDoc(doc(admin(), 'agentComputers', PC)))
        await assertSucceeds(getDocs(collection(admin(), 'agentComputers')))
        await assertSucceeds(deleteDoc(doc(admin(), 'agentComputers', PC)))
    })

    it('can open itself and say it was seen', async () => {
        await assertSucceeds(getDoc(doc(signedUp(PC), 'agentComputers', PC)))
        await assertSucceeds(updateDoc(doc(signedUp(PC), 'agentComputers', PC), { lastSeenAt: Timestamp.now(), version: '2' }))
    })

    it.each([{ name: 'Mine' }, { system: 'mac' }, { extra: 1 }, { lastSeenAt: 5 }, { version: '' }])(
        'cannot change itself with %o', async (change) => {
            await assertFails(updateDoc(doc(signedUp(PC), 'agentComputers', PC), change))
        },
    )

    it('cannot list, remove, or reach another', async () => {
        await seedComputer(OTHER_PC)
        const db = signedUp(PC)
        await assertFails(getDocs(collection(db, 'agentComputers')))
        await assertFails(deleteDoc(doc(db, 'agentComputers', PC)))
        await assertFails(getDoc(doc(db, 'agentComputers', OTHER_PC)))
        await assertFails(updateDoc(doc(db, 'agentComputers', OTHER_PC), { version: '2' }))
    })

    it.each(STAFF_ROLES)('are closed to %s', async (role) => {
        const db = staff(`${role}@example.com`)
        await assertFails(getDoc(doc(db, 'agentComputers', PC)))
        await assertFails(getDocs(collection(db, 'agentComputers')))
        await assertFails(updateDoc(doc(db, 'agentComputers', PC), { version: '2' }))
        await assertFails(deleteDoc(doc(db, 'agentComputers', PC)))
    })
})

describe.each([
    ['agentJobs', job],
    ['agentPackets', packets],
])('%s from a computer', (name, build) => {
    beforeEach(async () => {
        await seedComputer(PC)
        await seed(async (db) => {
            await setDoc(doc(db, name, 'mine'), build())
            await setDoc(doc(db, name, 'theirs'), build({ computer: OTHER_PC }))
            const owners: Record<string, unknown> = build()
            delete owners.computer
            await setDoc(doc(db, name, 'owners'), owners)
        })
    })
    const mine = (id = 'mine') => doc(signedUp(PC), name, id)

    it('can be created, read and replaced', async () => {
        await assertSucceeds(setDoc(mine('new'), build()))
        await assertSucceeds(getDoc(mine()))
        await assertSucceeds(setDoc(mine(), build()))
    })

    it.each(['theirs', 'owners'])('cannot reach the %s document', async (id) => {
        await assertFails(getDoc(mine(id)))
        await assertFails(setDoc(mine(id), build()))
        await assertFails(updateDoc(mine(id), { agent: 'nethmi' }))
    })

    it('cannot be listed or deleted', async () => {
        await assertFails(getDocs(collection(signedUp(PC), name)))
        await assertFails(deleteDoc(mine()))
    })

    it('cannot be given away or left without a computer', async () => {
        await assertFails(updateDoc(mine(), { computer: OTHER_PC }))
        await assertFails(updateDoc(mine(), { computer: deleteField() }))
        await assertFails(setDoc(mine('new'), build({ computer: OTHER_PC })))
    })

    it('cannot hold an extra field', async () => {
        await assertFails(setDoc(mine('new'), build({ extra: 1 })))
        await assertFails(updateDoc(mine(), { extra: 1 }))
    })

    it('is closed once the computer is removed', async () => {
        await seed((db) => deleteDoc(doc(db, 'agentComputers', PC)))
        await assertFails(getDoc(mine()))
        await assertFails(setDoc(mine(), build()))
        await assertFails(setDoc(mine('new'), build()))
    })

    it.each(STAFF_ROLES)('cannot be written or read by %s', async (role) => {
        const db = staff(`${role}@example.com`)
        await assertFails(getDoc(doc(db, name, 'mine')))
        await assertFails(setDoc(doc(db, name, 'new'), build()))
    })
})

describe('job updates and field checks', () => {
    beforeEach(async () => {
        await seedComputer(PC)
        await seed((db) => setDoc(doc(db, 'agentJobs', 'mine'), job()))
    })

    it('allows the watcher to update figures by field mask', async () => {
        await assertSucceeds(updateDoc(doc(signedUp(PC), 'agentJobs', 'mine'), {
            tokensByDay: { '2026-12-28': 200 }, cacheByDay: {}, activeSeconds: 20, title: 'Named',
        }))
    })

    it('allows a finished and a resumed job', async () => {
        const db = signedUp(PC)
        await assertSucceeds(setDoc(doc(db, 'agentJobs', 'mine'), job({ status: 'done', endedAt: Timestamp.now(), title: '' })))
        await assertSucceeds(setDoc(doc(db, 'agentJobs', 'mine'), job({ resumedAt: Timestamp.now() })))
    })

    it.each([
        { agent: 'x'.repeat(41) }, { title: 'x'.repeat(201) }, { status: 'paused' }, { startedAt: 'today' },
        { endedAt: 'today' }, { resumedAt: null }, { activeSeconds: -1 }, { activeSeconds: 1.5 },
        { tokensByDay: [] }, { cacheByDay: 1 }, { model: 'x'.repeat(101) },
    ])('refuses a job with %o', async (over) => {
        await assertFails(setDoc(doc(signedUp(PC), 'agentJobs', 'new'), job(over)))
        await assertFails(updateDoc(doc(signedUp(PC), 'agentJobs', 'mine'), over))
    })

    it.each([
        { updatedAt: 'now' }, { packets: {} }, { packets: Array(151).fill(1) }, { totals: [] },
        { totals: { extra: 1 } }, { agent: 5 },
    ])('refuses packets with %o', async (over) => {
        await assertFails(setDoc(doc(signedUp(PC), 'agentPackets', 'new'), packets(over)))
    })
})

describe('limits from a computer', () => {
    const own = `${PC}_${ACCOUNT}`
    const write = (id: string, data: object = limits()) => setDoc(doc(signedUp(PC), 'agentLimits', id), data)

    beforeEach(() => seedComputer(PC))

    it('can be saved and saved again, with or without reset times', async () => {
        const bare: Record<string, unknown> = limits()
        delete bare.fiveHourResetsAt
        delete bare.weeklyResetsAt
        await assertSucceeds(write(own))
        await assertSucceeds(write(own, bare))
    })

    it.each(['latest', `${OTHER_PC}_${ACCOUNT}`, `main_${ACCOUNT}`, `${PC}_abc`, `${own}0`])(
        'cannot be saved as %s', async (id) => {
            await assertFails(write(id))
        },
    )

    it.each([
        { computer: 'main' }, { fiveHourPercent: 101 }, { weeklyPercent: -1 }, { weeklyPercent: '5' },
        { fiveHourResetsAt: 'soon' }, { savedAt: 1 }, { account: 'x'.repeat(121) }, { extra: 1 },
    ])('refuses %o', async (over) => {
        await assertFails(write(own, limits(over)))
    })

    it('cannot be read, listed or deleted', async () => {
        await assertSucceeds(write(own))
        await assertFails(getDoc(doc(signedUp(PC), 'agentLimits', own)))
        await assertFails(getDocs(collection(signedUp(PC), 'agentLimits')))
        await assertFails(deleteDoc(doc(signedUp(PC), 'agentLimits', own)))
    })

    it('is closed once the computer is removed, and to staff', async () => {
        await seed((db) => deleteDoc(doc(db, 'agentComputers', PC)))
        await assertFails(write(own))
        await assertFails(setDoc(doc(staff('finance@example.com'), 'agentLimits', own), limits()))
    })
})

const bundle = [
    ['current', { version: '1', parts: 1, sha256: 'ab', savedAt: Timestamp.now() }],
    ['1-0', { data: Bytes.fromUint8Array(new Uint8Array([1])) }],
] as const

describe('what a computer may read', () => {
    beforeEach(async () => {
        await seedComputer(PC)
        await seed(async (db) => {
            for (const [id, data] of bundle) await setDoc(doc(db, 'agentBundle', id), data)
            await setDoc(doc(db, 'settings', 'agentSkills'), { off: [], updatedAt: Timestamp.now() })
        })
    })

    it.each(bundle)('opens agentBundle/%s for computers and admin, and no one writes it', async (id, data) => {
        await assertSucceeds(getDoc(doc(signedUp(PC), 'agentBundle', id)))
        await assertSucceeds(getDoc(doc(admin(), 'agentBundle', id)))
        await assertFails(setDoc(doc(signedUp(PC), 'agentBundle', id), data))
        await assertFails(setDoc(doc(admin(), 'agentBundle', id), data))
        await assertFails(deleteDoc(doc(admin(), 'agentBundle', id)))
        await assertFails(getDocs(collection(signedUp(PC), 'agentBundle')))
    })

    it.each(STAFF_ROLES)('keeps the bundle from %s', async (role) => {
        await assertFails(getDoc(doc(staff(`${role}@example.com`), 'agentBundle', 'current')))
    })

    it('opens the switched-off skills and does not change them', async () => {
        await assertSucceeds(getDoc(doc(signedUp(PC), 'settings', 'agentSkills')))
        await assertFails(setDoc(doc(signedUp(PC), 'settings', 'agentSkills'), { off: [], updatedAt: Timestamp.now() }))
    })

    it.each([
        ['settings', 'bankDetails'], ['invoices', 'INV-000001'], ['customers', 'c1'], ['staff', ADMIN],
        ['staffRecords', 'developer@example.com'],
    ])('keeps %s/%s closed', async (name, id) => {
        await assertFails(getDoc(doc(signedUp(PC), name, id)))
        await assertFails(setDoc(doc(signedUp(PC), name, id), { a: 1 }))
    })

    it('cannot change projects or list jobs', async () => {
        await assertFails(setDoc(doc(signedUp(PC), 'projects', 'p1'), { title: 'x' }))
        await assertFails(getDocs(collection(signedUp(PC), 'agentJobs')))
    })

    it.each([
        ['an unconnected computer', () => signedUp(OTHER_PC)],
        ['a password sign-in with its uid', () => signedUp(PC, 'password')],
    ])('refuses %s everywhere', async (_, db) => {
        for (const [name, id] of [
            ['agentBundle', 'current'], ['settings', 'agentSkills'], ['agentComputers', PC], ['agentComputers', OTHER_PC],
            ['agentConnectCodes', CODE], ['agentJobs', 'j'], ['agentPackets', 'j'], ['agentLimits', `${PC}_${ACCOUNT}`],
        ]) {
            await assertFails(getDoc(doc(db(), name, id)))
        }
        await assertFails(setDoc(doc(db(), 'agentJobs', 'new'), job({ computer: OTHER_PC })))
        await assertFails(setDoc(doc(db(), 'agentLimits', `${OTHER_PC}_${ACCOUNT}`), limits({ computer: OTHER_PC })))
    })

    it('loses everything when removed', async () => {
        await seed((db) => deleteDoc(doc(db, 'agentComputers', PC)))
        await assertFails(getDoc(doc(signedUp(PC), 'agentBundle', 'current')))
        await assertFails(getDoc(doc(signedUp(PC), 'settings', 'agentSkills')))
        await assertFails(getDoc(doc(signedUp(PC), 'agentComputers', PC)))
        await assertFails(setDoc(doc(signedUp(PC), 'agentComputers', PC), computer()))
    })
})
