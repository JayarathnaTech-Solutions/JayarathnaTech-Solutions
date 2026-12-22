import type { BankDetails, Customer, Engagement, Invoice, Project, Quote, StaffMember } from '../../types'

// Test data builders: set only the fields a test's assertion depends on and
// let the rest default.
export const buildStaffMember = (overrides: Partial<StaffMember> = {}): StaffMember => ({
    id: 'user@example.com',
    email: 'user@example.com',
    name: 'Test User',
    role: 'editor',
    invitedBy: 'admin@example.com',
    createdAt: new Date().toISOString(),
    ...overrides,
})

export const buildBankDetails = (overrides: Partial<BankDetails> = {}): BankDetails => ({
    bankName: 'Commercial Bank of Ceylon',
    accountName: 'JayarathnaTech Solutions (Pvt) Ltd',
    accountNumber: '1234567890',
    branchSwift: 'Colombo / CCEYLKLX',
    ...overrides,
})

export const buildEngagement = (overrides: Partial<Engagement> = {}): Engagement => ({
    id: 'eng1',
    customerId: 'customer1',
    customerEmail: 'customer@example.com',
    title: 'Website Rebuild',
    description: '',
    totalValue: 0,
    currency: 'USD',
    status: 'pending_advance',
    assignedDeveloperEmails: [],
    sprints: [],
    advanceInvoiceId: '',
    finalInvoiceId: '',
    createdBy: 'admin@example.com',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
})

export const buildProject = (overrides: Partial<Project> = {}): Project => ({
    id: 'project1',
    title: 'Ticketing Platform',
    description: 'Sells event tickets.',
    coverImageUrl: 'https://res.cloudinary.com/demo/cover.jpg',
    createdAt: '2026-08-06T00:00:00.000Z',
    category: 'Web Application',
    ...overrides,
})

export const buildCustomer = (overrides: Partial<Customer> = {}): Customer => ({
    id: 'customer1',
    uid: 'customer1',
    email: 'customer@example.com',
    name: 'Test Customer',
    mustChangePassword: false,
    createdBy: 'admin@example.com',
    createdAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
})

export const buildInvoice = (overrides: Partial<Invoice> = {}): Invoice => ({
    id: 'invoice1',
    engagementId: 'eng1',
    customerId: 'customer1',
    type: 'advance',
    amount: 1000,
    currency: 'LKR',
    paymentMethod: 'bank_transfer',
    status: 'pending',
    createdAt: '2026-12-10T06:00:00.000Z',
    ...overrides,
})

export const buildQuote = (overrides: Partial<Quote> = {}): Quote => ({
    id: 'quote1',
    clientName: 'Test Client',
    clientEmail: 'client@example.com',
    lineItems: [{ description: 'Website', quantity: 1, unitPrice: 1000 }],
    status: 'sent',
    currency: 'LKR',
    bufferPercent: 0,
    profitPercent: 0,
    splitPayment: true,
    includeBankDetails: true,
    createdAt: '2026-12-10T06:00:00.000Z',
    ...overrides,
})
