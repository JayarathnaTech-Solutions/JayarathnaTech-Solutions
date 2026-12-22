import type { BankDetails, Engagement, Project, StaffMember } from '../../types'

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
