import { useEffect, useState } from 'react'
import { Timestamp, collection, getCountFromServer, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { db } from '../firebase/config'
import { loadBilling } from './billing'
import {
    contactMessageFromDoc,
    projectFromDoc,
    quoteFromDoc,
    testimonialFromDoc,
} from './firestore'
import type { IDashboardData } from '../types'

const LIST_SIZE = 5

const emptyData: IDashboardData = {
    quotes: [],
    projects: [],
    messagesInWindow: [],
    recentMessages: [],
    unreadMessagesCount: 0,
    pendingTestimonials: [],
    pendingTestimonialsCount: 0,
    billing: null,
}

const loadDashboardData = async (isAdmin: boolean, monthsShown: number): Promise<IDashboardData> => {
    const now = new Date()
    const windowStart = Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth() - (monthsShown - 1), 1))
    const messages = collection(db, 'contactMessages')
    const pendingTestimonialsQuery = query(collection(db, 'testimonials'), where('status', '==', 'pending'))

    const [
        quotes,
        projects,
        messagesInWindow,
        recentMessages,
        unreadMessages,
        pendingTestimonials,
        pendingTestimonialsCount,
        billing,
    ] = await Promise.all([
        getDocs(collection(db, 'quotes')),
        getDocs(collection(db, 'projects')),
        getDocs(query(messages, where('createdAt', '>=', windowStart))),
        getDocs(query(messages, orderBy('createdAt', 'desc'), limit(LIST_SIZE))),
        getCountFromServer(query(messages, where('read', '==', false))),
        getDocs(query(pendingTestimonialsQuery, limit(LIST_SIZE))),
        getCountFromServer(pendingTestimonialsQuery),
        // The Firestore rules refuse these collections to every other role, and
        // one refused read would reject the whole Promise.all and blank the page.
        isAdmin ? loadBilling() : null,
    ])

    return {
        quotes: quotes.docs.map(quoteFromDoc),
        projects: projects.docs.map(projectFromDoc),
        messagesInWindow: messagesInWindow.docs.map(contactMessageFromDoc),
        recentMessages: recentMessages.docs.map(contactMessageFromDoc),
        unreadMessagesCount: unreadMessages.data().count,
        pendingTestimonials: pendingTestimonials.docs.map(testimonialFromDoc),
        pendingTestimonialsCount: pendingTestimonialsCount.data().count,
        billing,
    }
}

/** Everything the dashboard shows. `monthsShown` sets how far back messages are read for the metric cards. */
export const useDashboardData = (isAdmin: boolean, monthsShown: number) => {
    const [data, setData] = useState<IDashboardData | null>(null)
    const [error, setError] = useState(false)

    useEffect(() => {
        let cancelled = false

        loadDashboardData(isAdmin, monthsShown)
            .then((loaded) => {
                if (!cancelled) setData(loaded)
            })
            .catch(() => {
                if (cancelled) return
                setError(true)
                setData(emptyData)
            })

        return () => {
            cancelled = true
        }
    }, [isAdmin, monthsShown])

    return { data, error }
}
