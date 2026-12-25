import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from '@jest/globals'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore'

const PEOPLE = {
    admin: 'admin@example.com',
    ceo: 'ceo@example.com',
    finance: 'finance@example.com',
    editor: 'editor@example.com',
    hr: 'hr@example.com',
    uiux: 'uiux@example.com',
    developer: 'dev@example.com',
    qa: 'qa@example.com',
    intern: 'intern@example.com',
}

type Who = keyof typeof PEOPLE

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
            await setDoc(doc(db, 'staffRecords', email), { nic: '1' })
        }
        for (const path of ['quotes', 'customers', 'engagements', 'receipts', 'expenses', 'projects', 'companies', 'agreements']) {
            await setDoc(doc(db, path, 'saved'), { name: 'x' })
        }
        await setDoc(doc(db, 'invoices', 'saved'), { total: 100, amountPaid: 0 })
        await setDoc(doc(db, 'settings', 'bankDetails'), { accountNumber: '1' })
        await setDoc(doc(db, 'testimonials', 'saved'), { status: 'pending' })
    })
})

const as = (who: Who) =>
    testEnv.authenticatedContext(PEOPLE[who], { email: PEOPLE[who], email_verified: true }).firestore()

const accounts = ['quotes', 'customers', 'engagements', 'invoices', 'receipts', 'expenses']

describe('the ceo', () => {
    it.each([...accounts, 'staff'])('can list %s', async (path) => {
        await assertSucceeds(getDocs(collection(as('ceo'), path)))
    })

    it.each(accounts)('can open one of %s', async (path) => {
        await assertSucceeds(getDoc(doc(as('ceo'), path, 'saved')))
    })

    it.each(accounts)('cannot add to %s', async (path) => {
        await assertFails(setDoc(doc(as('ceo'), path, 'new'), { name: 'x' }))
    })

    it.each(accounts)('cannot change %s', async (path) => {
        await assertFails(updateDoc(doc(as('ceo'), path, 'saved'), { name: 'y' }))
    })

    it.each(accounts)('cannot delete from %s', async (path) => {
        await assertFails(deleteDoc(doc(as('ceo'), path, 'saved')))
    })

    it('cannot void an invoice', async () => {
        await assertFails(
            updateDoc(doc(as('ceo'), 'invoices', 'saved'), {
                voidedAt: new Date(),
                voidedBy: PEOPLE.ceo,
                voidReason: 'x',
            }),
        )
    })

    it('cannot take a number', async () => {
        await assertFails(setDoc(doc(as('ceo'), 'counters', 'invoices'), { last: 1 }))
    })

    it('can read the bank account', async () => {
        await assertSucceeds(getDoc(doc(as('ceo'), 'settings', 'bankDetails')))
    })

    it('cannot change the bank account', async () => {
        await assertFails(setDoc(doc(as('ceo'), 'settings', 'bankDetails'), { accountNumber: '2' }))
    })

    it.each(['staffRecords', 'agreements'])('cannot list %s', async (path) => {
        await assertFails(getDocs(collection(as('ceo'), path)))
    })

    it('cannot open a staff record', async () => {
        await assertFails(getDoc(doc(as('ceo'), 'staffRecords', PEOPLE.developer)))
    })

    it('cannot add a staff member', async () => {
        await assertFails(setDoc(doc(as('ceo'), 'staff', 'new@example.com'), { role: 'qa' }))
    })

    it('cannot change a staff member', async () => {
        await assertFails(updateDoc(doc(as('ceo'), 'staff', PEOPLE.qa), { role: 'developer' }))
    })

    it('cannot remove a staff member', async () => {
        await assertFails(deleteDoc(doc(as('ceo'), 'staff', PEOPLE.qa)))
    })

    it('cannot make itself an admin', async () => {
        await assertFails(updateDoc(doc(as('ceo'), 'staff', PEOPLE.ceo), { role: 'admin' }))
    })
})

describe('the bank account', () => {
    it.each(['admin', 'finance', 'editor'] as const)('can be read by %s', async (who) => {
        await assertSucceeds(getDoc(doc(as(who), 'settings', 'bankDetails')))
    })

    it.each(['hr', 'uiux', 'developer', 'qa', 'intern'] as const)('is closed to %s', async (who) => {
        await assertFails(getDoc(doc(as(who), 'settings', 'bankDetails')))
    })
})

const siteEditors = ['admin', 'editor'] as const
const others = ['ceo', 'finance', 'hr', 'uiux', 'developer', 'qa', 'intern'] as const

describe.each(['projects', 'companies'])('%s', (path) => {
    it.each(siteEditors)('can be added by %s', async (who) => {
        await assertSucceeds(setDoc(doc(as(who), path, 'new'), { name: 'x' }))
    })

    it.each(others)('cannot be added by %s', async (who) => {
        await assertFails(setDoc(doc(as(who), path, 'new'), { name: 'x' }))
    })

    it.each(others)('cannot be changed by %s', async (who) => {
        await assertFails(updateDoc(doc(as(who), path, 'saved'), { name: 'y' }))
    })

    it.each(others)('cannot be deleted by %s', async (who) => {
        await assertFails(deleteDoc(doc(as(who), path, 'saved')))
    })
})

describe('unapproved testimonials and invites', () => {
    it.each(siteEditors)('are open to %s', async (who) => {
        await assertSucceeds(getDoc(doc(as(who), 'testimonials', 'saved')))
    })

    it.each(others)('keep the testimonial from %s', async (who) => {
        await assertFails(getDoc(doc(as(who), 'testimonials', 'saved')))
    })

    it.each(others)('cannot be approved by %s', async (who) => {
        await assertFails(updateDoc(doc(as(who), 'testimonials', 'saved'), { status: 'approved' }))
    })

    it.each(others)('cannot be deleted by %s', async (who) => {
        await assertFails(deleteDoc(doc(as(who), 'testimonials', 'saved')))
    })

    it.each(siteEditors)('lets %s list invites', async (who) => {
        await assertSucceeds(getDocs(collection(as(who), 'testimonialInvites')))
    })

    it.each(siteEditors)('lets %s make an invite', async (who) => {
        await assertSucceeds(setDoc(doc(as(who), 'testimonialInvites', 'new'), { used: false }))
    })

    it.each(others)('stops %s listing invites', async (who) => {
        await assertFails(getDocs(collection(as(who), 'testimonialInvites')))
    })

    it.each(others)('stops %s making an invite', async (who) => {
        await assertFails(setDoc(doc(as(who), 'testimonialInvites', 'new'), { used: false }))
    })
})

describe('the ceo role', () => {
    const newPerson = 'new@example.com'

    it('can be given by an admin', async () => {
        await assertSucceeds(setDoc(doc(as('admin'), 'staff', newPerson), { role: 'ceo' }))
    })

    it('can be taken away by an admin', async () => {
        await assertSucceeds(updateDoc(doc(as('admin'), 'staff', PEOPLE.ceo), { role: 'qa' }))
    })

    it('cannot be given by hr to a new person', async () => {
        await assertFails(setDoc(doc(as('hr'), 'staff', newPerson), { role: 'ceo' }))
    })

    it('cannot be given by hr to someone already there', async () => {
        await assertFails(updateDoc(doc(as('hr'), 'staff', PEOPLE.qa), { role: 'ceo' }))
    })

    it('cannot be changed by hr', async () => {
        await assertFails(updateDoc(doc(as('hr'), 'staff', PEOPLE.ceo), { role: 'qa' }))
    })

    it('cannot be removed by hr', async () => {
        await assertFails(deleteDoc(doc(as('hr'), 'staff', PEOPLE.ceo)))
    })

    it.each(['admin', 'ceo', 'finance'] as const)('keeps the %s record from hr', async (who) => {
        await assertFails(getDoc(doc(as('hr'), 'staffRecords', PEOPLE[who])))
    })

    it.each(['ceo', 'finance'] as const)('stops hr writing the %s record', async (who) => {
        await assertFails(updateDoc(doc(as('hr'), 'staffRecords', PEOPLE[who]), { nic: '2' }))
    })

    it.each(['ceo', 'finance'] as const)('stops hr deleting the %s record', async (who) => {
        await assertFails(deleteDoc(doc(as('hr'), 'staffRecords', PEOPLE[who])))
    })

    it('leaves other records to hr', async () => {
        await assertSucceeds(getDoc(doc(as('hr'), 'staffRecords', PEOPLE.developer)))
    })
})
