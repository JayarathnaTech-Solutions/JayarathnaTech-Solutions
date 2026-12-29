import {
    collection,
    doc,
    getDocs,
    runTransaction,
    serverTimestamp,
    type QueryDocumentSnapshot,
    type Transaction,
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { customerFromDoc, invoiceFromDoc, receiptFromDoc } from './firestore'
import {
    allocatePayment,
    calcInvoiceTotals,
    dropAbandonedInvoices,
    findPaymentProblem,
    formatDocumentNumber,
    invoiceBalance,
    joinInvoiceParts,
    joinSplitInvoices,
    oldPaymentReceipts,
    roundMoney,
} from './invoices'
import type { Customer, IBilling, IInvoice, INewInvoice, INewPayment } from '../types'

/** A reason the person can act on; its message is shown as it is. */
export class BillingError extends Error {}

// Reads the last number inside the transaction, so two people saving at once
// can't get the same one: Firestore retries whichever finishes second.
const takeNextNumber = async (transaction: Transaction, counterId: string, prefix: string) => {
    const counterRef = doc(db, 'counters', counterId)
    const snapshot = await transaction.get(counterRef)
    const last = ((snapshot.data()?.last as number | undefined) ?? 0) + 1

    // Written by the caller, because a transaction must finish reading first.
    return { number: formatDocumentNumber(prefix, last), save: () => transaction.set(counterRef, { last }) }
}

const readInvoice = async (transaction: Transaction, invoiceId: string) => {
    const ref = doc(db, 'invoices', invoiceId)
    const snapshot = await transaction.get(ref)
    if (!snapshot.exists()) throw new BillingError('This invoice no longer exists.')

    return { ref, invoice: invoiceFromDoc(snapshot) }
}

const readParts = (transaction: Transaction, partIds: string[]) =>
    Promise.all(partIds.map((id) => readInvoice(transaction, id)))

const voidMark = (reason: string, staffEmail: string) => ({
    voidedAt: serverTimestamp(),
    voidedBy: staffEmail,
    voidReason: reason,
})

/** Saves the invoice under the next number and returns that number. A quote it came from is marked as invoiced. */
export const issueInvoice = (invoice: INewInvoice, staffEmail: string, quoteId?: string): Promise<string> =>
    runTransaction(db, async (transaction) => {
        const { number, save } = await takeNextNumber(transaction, 'invoices', 'INV')

        save()
        transaction.set(doc(db, 'invoices', number), {
            ...invoice,
            number,
            total: calcInvoiceTotals(invoice.items, invoice.taxPercent).total,
            amountPaid: 0,
            createdBy: staffEmail,
            createdAt: serverTimestamp(),
        })
        if (quoteId) transaction.update(doc(db, 'quotes', quoteId), { status: 'accepted', invoiceNumber: number })
        return number
    })

/** Takes a full or part payment: writes a receipt and lowers the invoice's balance together. */
export const recordPayment = (
    { partIds, billTo }: Pick<IInvoice, 'partIds' | 'billTo'>,
    payment: INewPayment,
    staffEmail: string,
): Promise<string> =>
    runTransaction(db, async (transaction) => {
        // Read again even though the caller has it: the balance may have moved.
        const parts = await readParts(transaction, partIds)
        const invoice = joinInvoiceParts(parts.map((part) => part.invoice))
        const problem = findPaymentProblem(invoice, payment.amount)
        if (problem) throw new BillingError(problem)
        const { number, save } = await takeNextNumber(transaction, 'receipts', 'RCT')
        const allocations = allocatePayment(
            parts.map((part) => part.invoice),
            payment.amount,
        )

        save()
        allocations.forEach((allocation) => {
            const part = parts.find(({ invoice: { id } }) => id === allocation.invoiceId)
            if (part) transaction.update(part.ref, { amountPaid: roundMoney(part.invoice.amountPaid + allocation.amount) })
        })
        transaction.set(doc(db, 'receipts', number), {
            ...payment,
            number,
            // The rules check that this invoice's paid amount went up.
            invoiceId: allocations[0].invoiceId,
            allocations,
            invoiceNumber: invoice.number,
            invoiceTotal: invoice.total,
            balanceAfter: roundMoney(invoiceBalance(invoice) - payment.amount),
            receivedFrom: billTo,
            currency: invoice.currency,
            createdBy: staffEmail,
            createdAt: serverTimestamp(),
        })
        return number
    })

export const voidInvoice = (
    { partIds }: Pick<IInvoice, 'partIds'>,
    reason: string,
    staffEmail: string,
): Promise<void> =>
    runTransaction(db, async (transaction) => {
        const parts = await readParts(transaction, partIds)
        const invoice = joinInvoiceParts(parts.map((part) => part.invoice))
        if (invoice.voidedAt) throw new BillingError('This invoice is already void.')
        if (invoice.amountPaid > invoice.paidWithoutReceipt) throw new BillingError('Void this invoice’s receipts first.')

        parts.forEach(({ ref }) => transaction.update(ref, { ...voidMark(reason, staffEmail), amountPaid: 0 }))
    })

/** Voids the receipt and puts its amount back on the invoice's balance. */
export const voidReceipt = (receiptId: string, reason: string, staffEmail: string): Promise<void> =>
    runTransaction(db, async (transaction) => {
        const receiptRef = doc(db, 'receipts', receiptId)
        const snapshot = await transaction.get(receiptRef)
        if (!snapshot.exists()) throw new BillingError('This receipt no longer exists.')
        const receipt = receiptFromDoc(snapshot)
        if (receipt.voidedAt) throw new BillingError('This receipt is already void.')
        const parts = await readParts(
            transaction,
            receipt.allocations.map((allocation) => allocation.invoiceId),
        )

        transaction.update(receiptRef, voidMark(reason, staffEmail))
        parts.forEach(({ ref, invoice }, index) =>
            transaction.update(ref, { amountPaid: roundMoney(invoice.amountPaid - receipt.allocations[index].amount) }),
        )
    })

// Old engagement invoices hold only ids for who they were for and what.
const withNames = (invoice: IInvoice, customers: ReadonlyMap<string, Customer>, titles: ReadonlyMap<string, string>) => {
    if (!invoice.engagementId) return invoice

    const { name, company, phone, email, address } = customers.get(invoice.customerId ?? '') ?? invoice.billTo
    const title = titles.get(invoice.engagementId)
    return {
        ...invoice,
        billTo: { name, company, phone, email, address },
        items: title ? invoice.items.map((item) => ({ ...item, name: title })) : invoice.items,
    }
}

const newestFirst = <T extends { createdAt: string }>(items: T[]) =>
    [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

/** Turns the documents of the four billing collections into what is shown, newest first. */
export const joinBilling = (
    invoiceDocs: QueryDocumentSnapshot[],
    receiptDocs: QueryDocumentSnapshot[],
    engagementDocs: QueryDocumentSnapshot[],
    customerDocs: QueryDocumentSnapshot[],
): IBilling => {
    const customersById = new Map(customerDocs.map((customer) => [customer.id, customerFromDoc(customer)]))
    const titles = new Map(engagementDocs.map((engagement) => [engagement.id, engagement.data().title as string]))

    const invoices = joinSplitInvoices(
        dropAbandonedInvoices(
            invoiceDocs.map((invoice) => withNames(invoiceFromDoc(invoice), customersById, titles)),
            new Set(titles.keys()),
        ),
    )
    const shownIds = new Set(invoices.flatMap((invoice) => invoice.partIds))
    const receipts = receiptDocs.map(receiptFromDoc).filter((receipt) => shownIds.has(receipt.invoiceId))

    return {
        invoices: newestFirst(invoices),
        receipts: newestFirst([...receipts, ...oldPaymentReceipts(invoices)]),
    }
}

/** Every invoice and receipt, newest first. Admin only: the rules refuse everyone else. */
export const loadBilling = async (): Promise<IBilling> => {
    const [invoices, receipts, engagements, customers] = await Promise.all([
        getDocs(collection(db, 'invoices')),
        getDocs(collection(db, 'receipts')),
        getDocs(collection(db, 'engagements')),
        getDocs(collection(db, 'customers')),
    ])

    return joinBilling(invoices.docs, receipts.docs, engagements.docs, customers.docs)
}
