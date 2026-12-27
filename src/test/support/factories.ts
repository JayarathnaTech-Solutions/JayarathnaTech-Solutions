import type { BankDetails, Customer, IProjectScreenshot, IAgentPacket, IAgentPackets, IAgreement, IBillingContact, IExpense, IInvoice, IReceipt, IWorkItem, Project, Quote, StaffMember } from '../../types'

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
    name: 'Test Customer',
    company: '',
    email: 'customer@example.com',
    phone: '',
    address: '',
    createdAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
})

export const buildBillingContact = (overrides: Partial<IBillingContact> = {}): IBillingContact => ({
    name: 'Test Customer',
    company: '',
    phone: '',
    email: 'customer@example.com',
    address: '',
    ...overrides,
})

export const buildInvoice = (overrides: Partial<IInvoice> = {}): IInvoice => ({
    id: 'INV-000001',
    number: 'INV-000001',
    billTo: buildBillingContact(),
    issueDate: '2026-12-10',
    dueDate: '2026-12-24',
    items: [{ name: 'Website', description: '', quantity: 1, unitPrice: 1000 }],
    currency: 'LKR',
    taxPercent: 0,
    total: 1000,
    amountPaid: 0,
    notes: '',
    createdAt: '2026-12-10T06:00:00.000Z',
    partIds: [overrides.id ?? 'INV-000001'],
    paidWithoutReceipt: 0,
    ...overrides,
})

export const buildReceipt = (overrides: Partial<IReceipt> = {}): IReceipt => ({
    id: 'RCT-000001',
    number: 'RCT-000001',
    invoiceId: 'INV-000001',
    invoiceNumber: 'INV-000001',
    invoiceTotal: 1000,
    balanceAfter: 0,
    receivedFrom: buildBillingContact(),
    paymentDate: '2026-12-12',
    method: 'bank_transfer',
    amount: 1000,
    currency: 'LKR',
    createdAt: '2026-12-12T06:00:00.000Z',
    allocations: [{ invoiceId: 'INV-000001', amount: overrides.amount ?? 1000 }],
    hasDocument: true,
    ...overrides,
})

export const buildAgreement = (overrides: Partial<IAgreement> = {}): IAgreement => ({
    id: 'agreement1',
    clientName: 'Test Client',
    clientAddress: '1 Test Road, Colombo',
    clientNic: '',
    effectiveDate: '2026-12-10',
    splitPayment: true,
    signedOn: '2026-12-10',
    createdAt: '2026-12-10T06:00:00.000Z',
    ...overrides,
})

export const buildExpense = (overrides: Partial<IExpense> = {}): IExpense => ({
    id: 'expense1',
    title: 'Domain renewal',
    project: 'Ticketing Platform',
    category: 'hosting',
    amount: 4500,
    currency: 'LKR',
    spentOn: '2026-12-20',
    createdAt: '2026-12-20T06:00:00.000Z',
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

export const buildWorkItem = (overrides: Partial<IWorkItem> = {}): IWorkItem => ({
    id: 'work1',
    kind: 'task',
    title: 'Test task',
    project: '',
    details: '',
    link: '',
    severity: '',
    version: '',
    rollback: '',
    assignee: '',
    assigneeName: '',
    status: 'todo',
    note: '',
    sentBack: 0,
    decidedBy: '',
    releasedOn: '',
    createdBy: 'admin@example.com',
    createdByName: 'Admin',
    createdAt: '2026-12-20T06:00:00.000Z',
    ...overrides,
})

export const buildPacket = (overrides: Partial<IAgentPacket> = {}): IAgentPacket => ({
    id: 'p1',
    at: new Date(2026, 11, 26, 15, 30, 5).toISOString(),
    direction: 'in',
    kind: 'file',
    name: 'src/lib/agentRing.ts',
    size: 17_000,
    tokens: 9_000,
    ...overrides,
})

export const buildPackets = (overrides: Partial<IAgentPackets> = {}): IAgentPackets => ({
    id: 'job1',
    agent: 'kavindu',
    updatedAt: new Date(2026, 11, 26, 15, 40).toISOString(),
    packets: [],
    totals: {
        in: { count: 0, size: 0 },
        out: { count: 0, size: 0 },
        kinds: {},
        filesRead: 0,
        filesChanged: 0,
        skills: [],
    },
    ...overrides,
})

export const buildScreenshot = (overrides: Partial<IProjectScreenshot> = {}): IProjectScreenshot => ({
    url: 'https://res.cloudinary.com/demo/image/upload/v1/shot.webp',
    view: 'web',
    caption: 'Home page',
    ...overrides,
})
