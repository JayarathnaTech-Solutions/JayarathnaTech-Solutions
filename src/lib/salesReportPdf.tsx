// Pairs a react-pdf template with its export function; see billingPdf.tsx.
/* eslint-disable react-refresh/only-export-components */
import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import { downloadPdf } from './downloadPdf'
import { formatDayRange, formatReportDay, formatReportMoney } from './salesReport'
import { siteLetterhead } from './siteInfo'
import type { ISalesReport } from '../types'

const ink = '#111827'

const styles = StyleSheet.create({
    page: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 40, fontSize: 7, fontFamily: 'Helvetica', color: ink },
    heading: { alignItems: 'center', marginBottom: 16 },
    title: { fontSize: 13 },
    company: { fontSize: 10, marginTop: 6 },
    range: { fontSize: 8.5, marginTop: 5 },
    row: { flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 3 },
    header: { borderTop: `1 solid ${ink}`, borderBottom: `1 solid ${ink}`, paddingVertical: 5, fontSize: 6.5 },
    group: { paddingTop: 7, paddingHorizontal: 3 },
    groupTotal: { borderTop: '0.7 solid #6b7280', fontFamily: 'Helvetica-Bold' },
    grandTotal: {
        borderTop: `2 solid ${ink}`,
        borderBottom: `2 solid ${ink}`,
        fontFamily: 'Helvetica-Bold',
        paddingVertical: 6,
        marginTop: 2,
    },
    date: { width: '12%', paddingLeft: 7 },
    type: { width: '10%' },
    number: { width: '10%' },
    customer: { width: '15%', paddingRight: 6 },
    description: { width: '16%', paddingRight: 6 },
    quantity: { width: '7%', textAlign: 'right' },
    money: { width: '10%', textAlign: 'right' },
    label: { width: '63%' },
    empty: { textAlign: 'center', paddingVertical: 24, fontSize: 9 },
    footer: { position: 'absolute', bottom: 16, left: 18, right: 18, textAlign: 'center', color: '#9ca3af', fontSize: 6.5 },
})

export const SalesReportDocument = ({ report, printedAt }: { report: ISalesReport; printedAt: Date }) => {
    const money = (amount: number) => formatReportMoney(amount, report.currency)

    return (
        <Document title="Sales by Product/Service Detail" author={siteLetterhead.registeredName}>
            <Page size="A4" orientation="landscape" style={styles.page}>
                <View style={styles.heading}>
                    <Text style={styles.title}>Sales by Product/Service Detail</Text>
                    <Text style={styles.company}>{siteLetterhead.registeredName}</Text>
                    <Text style={styles.range}>{formatDayRange(report.from, report.to)}</Text>
                </View>

                <View style={[styles.row, styles.header]} fixed>
                    <Text style={[styles.date, { paddingLeft: 0 }]}>TRANSACTION DATE</Text>
                    <Text style={styles.type}>TRANSACTION TYPE</Text>
                    <Text style={styles.number}>NUMBER</Text>
                    <Text style={styles.customer}>CUSTOMER FULL NAME</Text>
                    <Text style={styles.description}>LINE DESCRIPTION</Text>
                    <Text style={styles.quantity}>QUANTITY</Text>
                    <Text style={styles.money}>SALES PRICE</Text>
                    <Text style={styles.money}>AMOUNT</Text>
                    <Text style={styles.money}>BALANCE</Text>
                </View>

                {report.groups.length === 0 && <Text style={styles.empty}>No sales in this period.</Text>}

                {report.groups.map((group) => (
                    <View key={group.name}>
                        <Text style={styles.group} minPresenceAhead={30}>
                            {group.name}
                        </Text>
                        {group.rows.map((row) => (
                            <View key={row.key} style={styles.row} wrap={false}>
                                <Text style={styles.date}>{formatReportDay(row.date)}</Text>
                                <Text style={styles.type}>Invoice</Text>
                                <Text style={styles.number}>{row.number}</Text>
                                <Text style={styles.customer}>{row.customer}</Text>
                                <Text style={styles.description}>{row.description}</Text>
                                <Text style={styles.quantity}>{row.quantity.toFixed(2)}</Text>
                                <Text style={styles.money}>{money(row.unitPrice)}</Text>
                                <Text style={styles.money}>{money(row.amount)}</Text>
                                <Text style={styles.money}>{money(row.balance)}</Text>
                            </View>
                        ))}
                        <View style={[styles.row, styles.groupTotal]} wrap={false}>
                            <Text style={styles.label}>Total for {group.name}</Text>
                            <Text style={styles.quantity}>{group.quantity.toFixed(2)}</Text>
                            <Text style={styles.money} />
                            <Text style={styles.money}>{money(group.amount)}</Text>
                        </View>
                    </View>
                ))}

                <View style={[styles.row, styles.grandTotal]} wrap={false}>
                    <Text style={styles.label}>TOTAL</Text>
                    <Text style={styles.quantity}>{report.quantity.toFixed(2)}</Text>
                    <Text style={styles.money} />
                    <Text style={styles.money}>{money(report.amount)}</Text>
                </View>

                <Text style={styles.footer} fixed>
                    {report.currency} - Printed{' '}
                    {printedAt.toLocaleString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                    })}
                </Text>
            </Page>
        </Document>
    )
}

export const exportSalesReportPdf = async (report: ISalesReport) =>
    downloadPdf(
        await pdf(<SalesReportDocument report={report} printedAt={new Date()} />).toBlob(),
        `items-report-${report.from}-to-${report.to}.pdf`,
    )
