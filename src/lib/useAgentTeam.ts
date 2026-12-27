import { useCallback, useEffect, useState } from 'react'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase/config'
import { agentJobFromDoc, agentLimitsFromDoc } from './agentJobs'
import { limitsByAccount } from './agentMetrics'
import type { IAgentJob, IAgentLimits } from '../types'

/**
 * The newest AI agent jobs and the plan limits, live. `jobs` is null while
 * loading; `limits` holds one reading per Claude account, and is undefined while
 * loading and null when none are saved.
 */
export const useAgentTeam = () => {
    const [jobs, setJobs] = useState<IAgentJob[] | null>(null)
    const [limits, setLimits] = useState<IAgentLimits[] | null | undefined>(undefined)
    const [error, setError] = useState(false)
    const [isUnreachable, setIsUnreachable] = useState(false)
    // A listener that failed is dead: retrying means opening new ones.
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        const fail = () => setError(true)
        const stopJobs = onSnapshot(
            query(collection(db, 'agentJobs'), orderBy('startedAt', 'desc'), limit(200)),
            (snapshot) => {
                // With no connection Firestore answers from an empty cache, which
                // looks just like having no jobs. It answers again once connected.
                const isGuess = snapshot.empty && snapshot.metadata.fromCache
                setIsUnreachable(isGuess)
                if (!isGuess) setJobs(snapshot.docs.flatMap((document) => agentJobFromDoc(document) ?? []))
            },
            fail,
        )
        const stopLimits = onSnapshot(
            collection(db, 'agentLimits'),
            (snapshot) => {
                const readings = limitsByAccount(snapshot.docs.flatMap((document) => agentLimitsFromDoc(document) ?? []))
                setLimits(readings.length ? readings : null)
            },
            fail,
        )
        return () => {
            stopJobs()
            stopLimits()
        }
    }, [attempt])

    const retry = useCallback(() => {
        setError(false)
        setIsUnreachable(false)
        setAttempt((previous) => previous + 1)
    }, [])

    return { jobs, limits, error: error || isUnreachable, retry }
}
