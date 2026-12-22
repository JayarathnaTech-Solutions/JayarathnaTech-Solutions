import { collection, doc, getDocs, runTransaction, serverTimestamp, type Transaction } from 'firebase/firestore'
import { db } from '../firebase/config'
import { customerFromDoc, invoiceFromDoc, receiptFromDoc } from './firestore'
import {
    calcInvoiceTotals,
    dropAbandonedInvoices,
    findPaymentProblem,
    formatDocumentNumber,
    invoiceBalance,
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

const voidMark = (reason: string, staffEmail: string) => ({
    voidedAt: serverTimestamp(),
    voidedBy: staffEmail,
    voidReason: reason,
})

/** Saves the invoice under the next number and returns that number. */
export const issueInvoice = (invoice: INewInvoice, staffEmail: string): Promise<string> =>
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
        return number
    })

/** Takes a full or part payment: writes a receipt and lowers the invoice's balance together. */
export const recordPayment = (
    { id: invoiceId, billTo }: Pick<IInvoice, 'id' | 'billTo'>,
    payment: INewPayment,
    staffEmail: string,
): Promise<string> =>
    runTransaction(db, async (transaction) => {
        // Read again even though the caller has it: the balance may have moved.
        const { ref, invoice } = await readInvoice(transaction, invoiceId)
        const problem = findPaymentProblem(invoice, payment.amount)
        if (problem) throw new BillingError(problem)
        const { number, save } = await takeNextNumber(transaction, 'receipts', 'RCT')

        save()
        transaction.update(ref, { amountPaid: roundMoney(invoice.amountPaid + payment.amount) })
        transaction.set(doc(db, 'receipts', number), {
            ...payment,
            number,
            invoiceId,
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

export const voidInvoice = (invoiceId: string, reason: string, staffEmail: string): Promise<void> =>
    runTransaction(db, async (transaction) => {
        const { ref, invoice } = await readInvoice(transaction, invoiceId)
        if (invoice.voidedAt) throw new BillingError('This invoice is already void.')
        // Old engagement invoices were marked paid without a receipt.
        if (invoice.amountPaid > 0 && !invoice.paidOn) throw new BillingError('Void this invoice’s receipts first.')

        transaction.update(ref, { ...voidMark(reason, staffEmail), amountPaid: 0 })
    })

/** Voids the receipt and puts its amount back on the invoice's balance. */
export const voidReceipt = (receiptId: string, reason: string, staffEmail: string): Promise<void> =>
    runTransaction(db, async (transaction) => {
        const receiptRef = doc(db, 'receipts', receiptId)
        const snapshot = await transaction.get(receiptRef)
        if (!snapshot.exists()) throw new BillingError('This receipt no longer exists.')
        const receipt = receiptFromDoc(snapshot)
        if (receipt.voidedAt) throw new BillingError('This receipt is already void.')
        const { ref, invoice } = await readInvoice(transaction, receipt.invoiceId)

        transaction.update(receiptRef, voidMark(reason, staffEmail))
        transaction.update(ref, { amountPaid: roundMoney(invoice.amountPaid - receipt.amount) })
    })

const withCustomerName = (invoice: IInvoice, customers: ReadonlyMap<string, Customer>): IInvoice => {
    const customer = invoice.customerId && customers.get(invoice.customerId)
    if (!customer) return invoice

    const { name, company, phone, email, address } = customer
    return { ...invoice, billTo: { name, company, phone, email, address } }
}

/** Every invoice and receipt, newest first. Admin only: the rules refuse everyone else. */
export const loadBilling = async (): Promise<IBilling> => {
    const [invoices, receipts, engagements, customers] = await Promise.all([
        getDocs(collection(db, 'invoices')),
        getDocs(collection(db, 'receipts')),
        getDocs(collection(db, 'engagements')),
        getDocs(collection(db, 'customers')),
    ])
    const customersById = new Map(customers.docs.map((customer) => [customer.id, customerFromDoc(customer)]))
    const newestFirst = <T extends { createdAt: string }>(items: T[]) =>
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    return {
        invoices: newestFirst(
            dropAbandonedInvoices(
                invoices.docs.map((invoice) => withCustomerName(invoiceFromDoc(invoice), customersById)),
                new Set(engagements.docs.map((engagement) => engagement.id)),
            ),
        ),
        receipts: newestFirst(receipts.docs.map((receipt) => receiptFromDoc(receipt))),
    }
}
