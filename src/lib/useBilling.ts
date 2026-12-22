import { useCallback, useEffect, useState } from 'react'
import { loadBilling } from './billing'
import type { IBilling } from '../types'

/** Invoices and receipts for the Accounts pages; `billing` is null while loading or after a failed load. */
export const useBilling = () => {
    const [billing, setBilling] = useState<IBilling | null>(null)
    const [error, setError] = useState(false)

    const reload = useCallback(
        () =>
            loadBilling()
                .then((loaded) => {
                    setBilling(loaded)
                    setError(false)
                })
                .catch(() => setError(true)),
        [],
    )

    useEffect(() => {
        void reload()
    }, [reload])

    return { billing, error, reload }
}
