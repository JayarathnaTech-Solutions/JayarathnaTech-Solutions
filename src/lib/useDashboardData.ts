import { useEffect, useState } from 'react'
import { collection, getCountFromServer, getDocs, limit, query, where } from 'firebase/firestore'
import { db } from '../firebase/config'
import { loadBilling } from './billing'
import { projectFromDoc, quoteFromDoc, testimonialFromDoc } from './firestore'
import type { IDashboardData } from '../types'

const LIST_SIZE = 5

const emptyData: IDashboardData = {
    quotes: [],
    projects: [],
    pendingTestimonials: [],
    pendingTestimonialsCount: 0,
    billing: null,
}

const loadDashboardData = async (isAdmin: boolean): Promise<IDashboardData> => {
    const pendingTestimonialsQuery = query(collection(db, 'testimonials'), where('status', '==', 'pending'))

    const [
        quotes,
        projects,
        pendingTestimonials,
        pendingTestimonialsCount,
        billing,
    ] = await Promise.all([
        getDocs(collection(db, 'quotes')),
        getDocs(collection(db, 'projects')),
        getDocs(query(pendingTestimonialsQuery, limit(LIST_SIZE))),
        getCountFromServer(pendingTestimonialsQuery),
        // The Firestore rules refuse these collections to every other role, and
        // one refused read would reject the whole Promise.all and blank the page.
        isAdmin ? loadBilling() : null,
    ])

    return {
        quotes: quotes.docs.map(quoteFromDoc),
        projects: projects.docs.map(projectFromDoc),
        pendingTestimonials: pendingTestimonials.docs.map(testimonialFromDoc),
        pendingTestimonialsCount: pendingTestimonialsCount.data().count,
        billing,
    }
}

/** Everything the dashboard shows. */
export const useDashboardData = (isAdmin: boolean) => {
    const [data, setData] = useState<IDashboardData | null>(null)
    const [error, setError] = useState(false)

    useEffect(() => {
        let cancelled = false

        loadDashboardData(isAdmin)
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
    }, [isAdmin])

    return { data, error }
}
