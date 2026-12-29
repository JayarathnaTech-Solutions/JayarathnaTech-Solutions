import { useCallback, useEffect, useMemo, useState } from 'react'
import { collection, limit, onSnapshot, query, where, type Query, type QueryDocumentSnapshot } from 'firebase/firestore'
import { db } from '../firebase/config'
import { joinBilling } from './billing'
import { expensesQuery } from './expenses'
import { expenseFromDoc, projectFromDoc, quoteFromDoc, testimonialFromDoc } from './firestore'
import type { IDashboardData } from '../types'

const LIST_SIZE = 5
// Anyone can send a testimonial, so the reads they can cost are capped. Beyond
// this the count stops at the cap and the newest may be missing.
const MAX_PENDING = 100

type Part = 'quotes' | 'projects' | 'testimonials' | 'invoices' | 'receipts' | 'engagements' | 'customers' | 'expenses'

type Parts = Partial<Record<Part, QueryDocumentSnapshot[]>>

const partQueries = (isAdmin: boolean): [Part, Query][] => {
    const shared: [Part, Query][] = [
        ['quotes', collection(db, 'quotes')],
        ['projects', collection(db, 'projects')],
        ['testimonials', query(collection(db, 'testimonials'), where('status', '==', 'pending'), limit(MAX_PENDING))],
    ]
    // The Firestore rules refuse the rest to every other role, and one refused
    // listener would put the whole page in its error state.
    if (!isAdmin) return shared

    return [
        ...shared,
        ['invoices', collection(db, 'invoices')],
        ['receipts', collection(db, 'receipts')],
        ['engagements', collection(db, 'engagements')],
        ['customers', collection(db, 'customers')],
        ['expenses', expensesQuery()],
    ]
}

/** Null until every part this person may read has answered. */
const buildData = (parts: Parts, isAdmin: boolean): IDashboardData | null => {
    const { quotes, projects, testimonials, invoices, receipts, engagements, customers, expenses } = parts
    if (!quotes || !projects || !testimonials) return null

    const shared = {
        quotes: quotes.map(quoteFromDoc),
        projects: projects.map(projectFromDoc),
        pendingTestimonials: testimonials
            .map(testimonialFromDoc)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, LIST_SIZE),
        pendingTestimonialsCount: testimonials.length,
    }
    if (!isAdmin) return { ...shared, billing: null, expenses: null }
    if (!invoices || !receipts || !engagements || !customers || !expenses) return null

    return {
        ...shared,
        billing: joinBilling(invoices, receipts, engagements, customers),
        expenses: expenses.map(expenseFromDoc),
    }
}

/** Everything the dashboard shows, live. */
export const useDashboardData = (isAdmin: boolean) => {
    const [parts, setParts] = useState<Parts>({})
    const [failed, setFailed] = useState(false)
    const [unreachable, setUnreachable] = useState<Partial<Record<Part, boolean>>>({})
    // A listener that failed is dead: retrying means opening new ones.
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        const answered = new Set<Part>()
        const stops = partQueries(isAdmin).map(([part, target]) =>
            onSnapshot(
                target,
                // Without this an empty collection never answers again after the
                // connection returns: only its "from cache" mark changes.
                { includeMetadataChanges: true },
                (snapshot) => {
                    // With no connection Firestore answers from an empty cache, which
                    // looks just like having nothing. Once the server has answered, a
                    // lost connection no longer puts what is shown in doubt.
                    const isGuess = snapshot.empty && snapshot.metadata.fromCache && !answered.has(part)
                    setUnreachable((previous) => ({ ...previous, [part]: isGuess }))
                    if (isGuess) return
                    answered.add(part)
                    setParts((previous) => ({ ...previous, [part]: snapshot.docs }))
                },
                () => setFailed(true),
            ),
        )
        return () => stops.forEach((stop) => stop())
    }, [isAdmin, attempt])

    const retry = useCallback(() => {
        setParts({})
        setFailed(false)
        setUnreachable({})
        setAttempt((previous) => previous + 1)
    }, [])

    const data = useMemo(() => buildData(parts, isAdmin), [parts, isAdmin])

    return { data, error: failed || Object.values(unreachable).some(Boolean), retry }
}
