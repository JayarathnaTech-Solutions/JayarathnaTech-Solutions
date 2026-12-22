// This module builds PDF documents (not React UI components) and pairs the
// react-pdf templates with export functions, so it doesn't fit the
// component-only-exports shape Fast Refresh expects.
/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react'
import { Document, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import logo from '../assets/logo.png'
import { downloadPdf } from './downloadPdf'
import {
    calcInvoiceTotals,
    formatDay,
    formatPrintedMoney,
    invoiceItemAmount,
    invoiceSeal,
    paymentMethodLabels,
    receiptSeal,
    toDay,
} from './invoices'
import { PdfSeal } from './pdfSeal'
import { siteLetterhead } from './siteInfo'
import type { IBillingContact, IInvoice, IReceipt, ISeal, IVoidable } from '../types'

const ink = '#1f2937'
const muted = '#6b7280'
const line = '#e5e7eb'

// Page padding repeats on every page, so a long invoice doesn't start its
// second page at the paper's edge; the band on page one reaches back over it.
const PAGE_TOP = 34

const styles = StyleSheet.create({
    page: { fontSize: 9.5, fontFamily: 'Helvetica', color: ink, paddingTop: PAGE_TOP, paddingBottom: 60 },
    band: { backgroundColor: '#f3f4f6', marginTop: -PAGE_TOP, paddingHorizontal: 37, paddingTop: 28, paddingBottom: 24 },
    bandTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    logo: { width: 152, height: 40 },
    heading: { alignItems: 'flex-end' },
    title: { fontSize: 29, fontFamily: 'Helvetica-Bold', color: '#111827' },
    number: { fontSize: 10, marginTop: 6 },
    facts: { flexDirection: 'row', marginTop: 26 },
    fact: { flex: 1, alignItems: 'center' },
    factLabel: { color: '#4b5563', marginBottom: 5 },
    factValue: { fontSize: 12.5, color: '#111827' },
    body: { paddingHorizontal: 37, paddingTop: 42 },
    parties: { flexDirection: 'row', justifyContent: 'space-between' },
    party: { width: '48%' },
    partyHeading: { fontSize: 11.5, fontFamily: 'Helvetica-Bold', color: '#374151', marginBottom: 11 },
    partyLine: { marginBottom: 5 },
    right: { textAlign: 'right' },
    bold: { fontFamily: 'Helvetica-Bold' },
    tableHeader: {
        flexDirection: 'row',
        marginTop: 34,
        paddingHorizontal: 5,
        paddingBottom: 14,
        fontSize: 8.5,
        fontFamily: 'Helvetica-Bold',
        color: '#374151',
    },
    row: { flexDirection: 'row', paddingHorizontal: 5, paddingBottom: 9, marginBottom: 9, borderBottom: `1 solid ${line}` },
    grow: { flex: 1, paddingRight: 12 },
    quantity: { width: 60, textAlign: 'right' },
    money: { width: 125, textAlign: 'right' },
    itemName: { color: '#1e3a5f' },
    itemNote: { fontSize: 8.5, color: muted, marginTop: 3 },
    totals: { width: 240, marginLeft: 'auto', marginTop: 18 },
    totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 9, paddingVertical: 7 },
    finalRow: { borderTop: '1 solid #9ca3af', fontFamily: 'Helvetica-Bold', paddingTop: 10 },
    note: { marginTop: 26, color: '#4b5563', lineHeight: 1.5 },
    footer: { position: 'absolute', bottom: 26, left: 37, right: 37, fontSize: 8, color: muted, textAlign: 'center' },
})

interface IBillingPageProps extends IVoidable {
    title: string
    number: string
    seal: ISeal
    facts: { label: string; value: string }[]
    contactHeading: string
    contact: IBillingContact
    children: ReactNode
}

const addressParts = siteLetterhead.address.split(', ')

const companyLines = [
    // Street, then town and country: on one line it wraps mid-name.
    addressParts.slice(0, -2).join(', '),
    addressParts.slice(-2).join(', '),
    `Reg. No: ${siteLetterhead.regNo}`,
    siteLetterhead.phone,
    siteLetterhead.email,
]

const contactLines = (contact: IBillingContact) =>
    [contact.name, contact.company, contact.phone, contact.email, ...contact.address.split('\n')].filter(
        (text) => text.trim() !== '',
    )

const BillingPage = ({ title, number, seal, facts, contactHeading, contact, voidReason, children }: IBillingPageProps) => (
    <Document title={`${title} ${number}`} author={siteLetterhead.registeredName}>
        <Page size="A4" style={styles.page}>
            <PdfSeal seal={seal} />
            <View style={styles.band}>
                <View style={styles.bandTop}>
                    <Image src={logo} style={styles.logo} />
                    <View style={styles.heading}>
                        <Text style={styles.title}>{title}</Text>
                        <Text style={styles.number}>{number}</Text>
                    </View>
                </View>
                <View style={styles.facts}>
                    {facts.map((fact) => (
                        <View key={fact.label} style={styles.fact}>
                            <Text style={styles.factLabel}>{fact.label}</Text>
                            <Text style={styles.factValue}>{fact.value}</Text>
                        </View>
                    ))}
                </View>
            </View>
            <View style={styles.body}>
                <View style={styles.parties}>
                    <View style={styles.party}>
                        <Text style={styles.partyHeading}>{contactHeading}</Text>
                        {contactLines(contact).map((text, index) => (
                            <Text key={index} style={styles.partyLine}>
                                {text}
                            </Text>
                        ))}
                    </View>
                    <View style={[styles.party, styles.right]}>
                        <Text style={styles.partyHeading}>From</Text>
                        <Text style={[styles.partyLine, styles.bold]}>{siteLetterhead.registeredName}</Text>
                        {companyLines.map((text) => (
                            <Text key={text} style={styles.partyLine}>
                                {text}
                            </Text>
                        ))}
                    </View>
                </View>
                {children}
                {voidReason && <Text style={styles.note}>Void: {voidReason}</Text>}
            </View>
            <Text
                style={styles.footer}
                fixed
                render={({ pageNumber, totalPages }) => (totalPages > 1 ? `${number} - Page ${pageNumber} of ${totalPages}` : '')}
            />
        </Page>
    </Document>
)

const TotalRow = ({ label, value, final = false }: { label: string; value: string; final?: boolean }) => (
    <View style={final ? [styles.totalRow, styles.finalRow] : styles.totalRow}>
        <Text>{label}</Text>
        <Text>{value}</Text>
    </View>
)

export const InvoiceDocument = ({ invoice, today }: { invoice: IInvoice; today: string }) => {
    const { subtotal, tax, total } = calcInvoiceTotals(invoice.items, invoice.taxPercent)
    const money = (amount: number) => formatPrintedMoney(amount, invoice.currency)
    const isPartPaid = invoice.amountPaid > 0 && invoice.amountPaid < total

    return (
        <BillingPage
            title="INVOICE"
            number={invoice.number}
            seal={invoiceSeal(invoice, today)}
            facts={[
                { label: 'Invoice Date', value: formatDay(invoice.issueDate) },
                { label: 'Due Date', value: invoice.dueDate ? formatDay(invoice.dueDate) : 'On receipt' },
            ]}
            contactHeading="Bill To"
            contact={invoice.billTo}
            voidReason={invoice.voidReason}
        >
            <View style={styles.tableHeader}>
                <Text style={styles.grow}>DESCRIPTION</Text>
                <Text style={styles.quantity}>QUANTITY</Text>
                <Text style={styles.money}>PRICE</Text>
                <Text style={styles.money}>AMOUNT</Text>
            </View>
            {invoice.items.map((item, index) => (
                <View key={index} style={styles.row} wrap={false}>
                    <View style={styles.grow}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        {item.description !== '' && <Text style={styles.itemNote}>{item.description}</Text>}
                    </View>
                    <Text style={styles.quantity}>{item.quantity}</Text>
                    <Text style={styles.money}>{money(item.unitPrice)}</Text>
                    <Text style={styles.money}>{money(invoiceItemAmount(item))}</Text>
                </View>
            ))}
            <View style={styles.totals} wrap={false}>
                <TotalRow label="Subtotal" value={money(subtotal)} />
                <TotalRow label={invoice.taxPercent > 0 ? `Tax (${invoice.taxPercent}%)` : 'No Tax'} value={money(tax)} />
                <TotalRow label="Total" value={money(total)} final />
                {isPartPaid && (
                    <>
                        <TotalRow label="Paid so far" value={money(invoice.amountPaid)} />
                        <TotalRow label="Balance due" value={money(total - invoice.amountPaid)} final />
                    </>
                )}
            </View>
            {invoice.notes !== '' && <Text style={styles.note}>{invoice.notes}</Text>}
        </BillingPage>
    )
}

export const ReceiptDocument = ({ receipt }: { receipt: IReceipt }) => {
    const money = (amount: number) => formatPrintedMoney(amount, receipt.currency)

    return (
        <BillingPage
            title="RECEIPT"
            number={receipt.number}
            seal={receiptSeal(receipt)}
            facts={[
                { label: 'Payment Date', value: formatDay(receipt.paymentDate) },
                { label: 'For Invoice', value: receipt.invoiceNumber },
            ]}
            contactHeading="Received From"
            contact={receipt.receivedFrom}
            voidReason={receipt.voidReason}
        >
            <View style={styles.tableHeader}>
                <Text style={styles.grow}>DESCRIPTION</Text>
                <Text style={styles.money}>AMOUNT</Text>
            </View>
            <View style={styles.row}>
                <Text style={styles.grow}>Invoice {receipt.invoiceNumber} total</Text>
                <Text style={styles.money}>{money(receipt.invoiceTotal)}</Text>
            </View>
            <View style={styles.row}>
                <View style={styles.grow}>
                    <Text style={[styles.itemName, styles.bold]}>This payment</Text>
                    <Text style={styles.itemNote}>{paymentMethodLabels[receipt.method]}</Text>
                </View>
                <Text style={[styles.money, styles.bold]}>{money(receipt.amount)}</Text>
            </View>
            <View style={styles.totals} wrap={false}>
                <TotalRow label="Amount received" value={money(receipt.amount)} />
                <TotalRow label="Balance" value={money(receipt.balanceAfter)} final />
            </View>
        </BillingPage>
    )
}

export const exportInvoicePdf = async (invoice: IInvoice) =>
    downloadPdf(
        await pdf(<InvoiceDocument invoice={invoice} today={toDay(new Date())} />).toBlob(),
        `${invoice.number}.pdf`,
    )

export const exportReceiptPdf = async (receipt: IReceipt) =>
    downloadPdf(await pdf(<ReceiptDocument receipt={receipt} />).toBlob(), `${receipt.number}.pdf`)
