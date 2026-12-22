import { useCallback, useEffect, useState } from 'react'
import { loadAgreements } from './agreements'
import type { IAgreement } from '../types'

/** Saved agreements; `agreements` is null while loading or after a failed load. */
export const useAgreements = () => {
    const [agreements, setAgreements] = useState<IAgreement[] | null>(null)
    const [error, setError] = useState(false)

    const reload = useCallback(
        () =>
            loadAgreements()
                .then((loaded) => {
                    setAgreements(loaded)
                    setError(false)
                })
                .catch(() => setError(true)),
        [],
    )

    useEffect(() => {
        void reload()
    }, [reload])

    return { agreements, error, reload }
}
