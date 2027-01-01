import {
    Timestamp,
    type DocumentData,
    type QueryDocumentSnapshot,
    type DocumentSnapshot,
} from 'firebase/firestore'
import { toDay } from './invoices'
import { readPaymentPlan } from './paymentPlan'
import { defaultIncludeBankDetails } from './quote'
import type {
    BankDetails,
    Company,
    Customer,
    IBillingContact,
    IAgreement,
    IExpense,
    IInvoice,
    IReceipt,
    IVoidable,
    IWorkItem,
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
import { screenshotsFrom } from './screenshots'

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
        screenshots: screenshotsFrom(data.screenshots),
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

export const agreementFromDoc = (doc: QueryDocumentSnapshot<DocumentData>): IAgreement => {
    const data = doc.data()
    return {
        id: doc.id,
        clientName: data.clientName,
        clientAddress: data.clientAddress,
        clientNic: data.clientNic,
        effectiveDate: data.effectiveDate,
        paymentPlan: readPaymentPlan(data),
        signedOn: data.signedOn,
        createdAt: toIsoString(data.createdAt),
    }
}

export const expenseFromDoc = (doc: QueryDocumentSnapshot<DocumentData>): IExpense => {
    const data = doc.data()
    return {
        id: doc.id,
        title: data.title,
        project: data.project,
        category: data.category,
        amount: data.amount,
        currency: data.currency,
        spentOn: data.spentOn,
        createdAt: toIsoString(data.createdAt),
    }
}

export const workItemFromDoc = (doc: QueryDocumentSnapshot<DocumentData>): IWorkItem => {
    const data = doc.data()
    return {
        id: doc.id,
        kind: data.kind,
        title: data.title,
        project: data.project,
        details: data.details,
        link: data.link,
        severity: data.severity,
        version: data.version,
        rollback: data.rollback,
        assignee: data.assignee,
        assigneeName: data.assigneeName,
        status: data.status,
        note: data.note,
        decidedBy: data.decidedBy,
        releasedOn: data.releasedOn,
        createdBy: data.createdBy,
        createdByName: data.createdByName,
        createdAt: toIsoString(data.createdAt),
        sentBack: data.sentBack ?? 0,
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
// amount paid. The customer's and project's names are looked up by the caller
// (see `loadBilling`).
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
                name: 'Project',
                description: data.type === 'advance' ? 'Advance payment' : 'Final payment',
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
        partIds: [id],
        paidWithoutReceipt: isVerified && !data.voidedAt ? data.amount : 0,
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
        partIds: [doc.id],
        paidWithoutReceipt: 0,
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
        allocations: data.allocations ?? [{ invoiceId: data.invoiceId, amount: data.amount }],
        hasDocument: true,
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
        paymentPlan: readPaymentPlan(data),
        includeBankDetails: data.includeBankDetails ?? defaultIncludeBankDetails,
        customerRequirements: data.customerRequirements ?? undefined,
        invoiceNumber: data.invoiceNumber ?? undefined,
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
