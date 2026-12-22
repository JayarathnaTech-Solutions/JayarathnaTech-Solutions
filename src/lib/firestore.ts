import {
    Timestamp,
    addDoc,
    collection,
    serverTimestamp,
    type DocumentData,
    type QueryDocumentSnapshot,
    type DocumentSnapshot,
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { toDay } from './invoices'
import { defaultIncludeBankDetails, defaultSplitPayment } from './quote'
import type {
    BankDetails,
    Company,
    ContactMessage,
    Customer,
    IBillingContact,
    IInvoice,
    IReceipt,
    IVoidable,
    Project,
    Quote,
    QuoteCurrency,
    QuoteLineItem,
    QuoteStatus,
    StaffMember,
    StaffPersonalInfo,
    Testimonial,
    TestimonialInvite,
} from '../types'

export function toIsoString(value: unknown): string {
    if (value instanceof Timestamp) return value.toDate().toISOString()
    if (typeof value === 'string') return value
    return new Date().toISOString()
}

export function projectFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): Project {
    const data = doc.data()
    if (!data) throw new Error(`Project document ${doc.id} does not exist`)
    return {
        id: doc.id,
        title: data.title,
        description: data.description,
        coverImageUrl: data.coverImageUrl,
        createdAt: toIsoString(data.createdAt),
        category: data.category,
        client: data.client,
        technologies: data.technologies,
        challenge: data.challenge,
        solution: data.solution,
        keyFeatures: data.keyFeatures,
    }
}

export function companyFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): Company {
    const data = doc.data()
    if (!data) throw new Error(`Company ${doc.id} does not exist`)
    return {
        id: doc.id,
        name: data.name,
        logoUrl: data.logoUrl,
        websiteUrl: data.websiteUrl,
        createdAt: toIsoString(data.createdAt),
    }
}

export function testimonialInviteFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): TestimonialInvite {
    const data = doc.data()
    if (!data) throw new Error(`Testimonial invite ${doc.id} does not exist`)
    return {
        id: doc.id,
        token: data.token ?? doc.id,
        used: data.used ?? false,
        createdAt: toIsoString(data.createdAt),
    }
}

export function staffMemberFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): StaffMember {
    const data = doc.data()
    if (!data) throw new Error(`Staff member ${doc.id} does not exist`)
    return {
        id: doc.id,
        email: data.email,
        name: data.name,
        role: data.role,
        invitedBy: data.invitedBy,
        createdAt: toIsoString(data.createdAt),
    }
}

export function staffPersonalInfoFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): StaffPersonalInfo {
    const data = doc.data()
    if (!data) throw new Error(`Staff personal info ${doc.id} does not exist`)
    return {
        id: doc.id,
        nic: data.nic ?? '',
        birthday: data.birthday ?? '',
        address: data.address ?? '',
        phone1: data.phone1 ?? '',
        phone2: data.phone2 ?? '',
        nicFrontUrl: data.nicFrontUrl ?? '',
        nicBackUrl: data.nicBackUrl ?? '',
        updatedAt: toIsoString(data.updatedAt),
        updatedBy: data.updatedBy ?? '',
    }
}

export function customerFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): Customer {
    const data = doc.data()
    if (!data) throw new Error(`Customer ${doc.id} does not exist`)
    return {
        id: doc.id,
        name: data.name,
        company: data.company ?? '',
        email: data.email ?? '',
        phone: data.phone ?? '',
        address: data.address ?? '',
        createdAt: toIsoString(data.createdAt),
    }
}

export function bankDetailsFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): BankDetails | null {
    const data = doc.data()
    if (!data) return null
    return {
        bankName: data.bankName ?? '',
        accountName: data.accountName ?? '',
        accountNumber: data.accountNumber ?? '',
        branchSwift: data.branchSwift ?? '',
    }
}

const billingContactFrom = (data: DocumentData | undefined): IBillingContact => ({
    name: data?.name ?? '',
    company: data?.company ?? '',
    phone: data?.phone ?? '',
    email: data?.email ?? '',
    address: data?.address ?? '',
})

const voidMarkFrom = (data: DocumentData): IVoidable =>
    data.voidedAt ? { voidedAt: toIsoString(data.voidedAt), voidReason: data.voidReason ?? '' } : {}

// The old engagements feature kept invoices in this same collection: half the
// engagement's price each, no number, no items, and `status` instead of an
// amount paid. Only the customer's id was stored, so the name is looked up by
// the caller (see `loadBilling`).
const legacyInvoiceFrom = (id: string, data: DocumentData): IInvoice => {
    const isVerified = data.status === 'verified'
    const createdAt = toIsoString(data.createdAt)

    return {
        id,
        number: id.slice(0, 6).toUpperCase(),
        billTo: billingContactFrom(undefined),
        issueDate: toDay(new Date(createdAt)),
        dueDate: null,
        items: [
            {
                name: data.type === 'advance' ? 'Advance payment' : 'Final payment',
                description: '',
                quantity: 1,
                unitPrice: data.amount,
            },
        ],
        currency: data.currency ?? 'USD',
        taxPercent: 0,
        total: data.amount,
        amountPaid: data.amountPaid ?? (isVerified ? data.amount : 0),
        notes: '',
        createdAt,
        engagementId: data.engagementId,
        customerId: data.customerId,
        ...(isVerified && !data.voidedAt
            ? { paidOn: toDay(new Date(data.verifiedAt ? toIsoString(data.verifiedAt) : createdAt)) }
            : {}),
        ...voidMarkFrom(data),
    }
}

export const invoiceFromDoc = (
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): IInvoice => {
    const data = doc.data()
    if (!data) throw new Error(`Invoice ${doc.id} does not exist`)
    if (data.engagementId) return legacyInvoiceFrom(doc.id, data)
    return {
        id: doc.id,
        number: data.number,
        billTo: billingContactFrom(data.billTo),
        issueDate: data.issueDate,
        dueDate: data.dueDate,
        items: data.items,
        currency: data.currency,
        taxPercent: data.taxPercent ?? 0,
        total: data.total,
        amountPaid: data.amountPaid,
        notes: data.notes ?? '',
        createdAt: toIsoString(data.createdAt),
        ...voidMarkFrom(data),
    }
}

export const receiptFromDoc = (
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): IReceipt => {
    const data = doc.data()
    if (!data) throw new Error(`Receipt ${doc.id} does not exist`)
    return {
        id: doc.id,
        number: data.number,
        invoiceId: data.invoiceId,
        invoiceNumber: data.invoiceNumber,
        invoiceTotal: data.invoiceTotal,
        balanceAfter: data.balanceAfter,
        receivedFrom: billingContactFrom(data.receivedFrom),
        paymentDate: data.paymentDate,
        method: data.method,
        amount: data.amount,
        currency: data.currency,
        createdAt: toIsoString(data.createdAt),
        ...voidMarkFrom(data),
    }
}

export function quoteFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): Quote {
    const data = doc.data()
    if (!data) throw new Error(`Quote ${doc.id} does not exist`)
    return {
        id: doc.id,
        clientName: data.clientName,
        clientEmail: data.clientEmail,
        lineItems: (data.lineItems as QuoteLineItem[] | undefined) ?? [],
        status: data.status as QuoteStatus,
        currency: (data.currency as QuoteCurrency | undefined) ?? 'USD',
        bufferPercent: data.bufferPercent ?? 0,
        profitPercent: data.profitPercent ?? 0,
        splitPayment: data.splitPayment ?? defaultSplitPayment,
        includeBankDetails: data.includeBankDetails ?? defaultIncludeBankDetails,
        customerRequirements: data.customerRequirements ?? undefined,
        createdAt: toIsoString(data.createdAt),
    }
}

export function testimonialFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): Testimonial {
    const data = doc.data()
    if (!data) throw new Error(`Testimonial ${doc.id} does not exist`)
    return {
        id: doc.id,
        clientName: data.clientName,
        message: data.message,
        rating: data.rating,
        status: data.status,
        createdAt: toIsoString(data.createdAt),
    }
}

export function contactMessageFromDoc(
    doc: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): ContactMessage {
    const data = doc.data()
    if (!data) throw new Error(`Contact message ${doc.id} does not exist`)
    return {
        id: doc.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        message: data.message,
        read: data.read,
        createdAt: toIsoString(data.createdAt),
        source: data.source ?? 'contact-form',
    }
}

export function createContactMessage(input: {
    name: string
    email: string
    message: string
    phone?: string
    source?: 'contact-form' | 'chat'
}) {
    return addDoc(collection(db, 'contactMessages'), {
        name: input.name,
        email: input.email,
        message: input.message,
        ...(input.phone ? { phone: input.phone } : {}),
        ...(input.source ? { source: input.source } : {}),
        read: false,
        createdAt: serverTimestamp(),
    })
}
