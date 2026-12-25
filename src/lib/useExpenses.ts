import { useCallback, useEffect, useState } from 'react'
import { loadExpenses } from './expenses'
import type { IExpense } from '../types'

/** Saved expenses; `expenses` is null while loading or after a failed load. */
export const useExpenses = () => {
    const [expenses, setExpenses] = useState<IExpense[] | null>(null)
    const [error, setError] = useState(false)

    const reload = useCallback(
        () =>
            loadExpenses()
                .then((loaded) => {
                    setExpenses(loaded)
                    setError(false)
                })
                .catch(() => setError(true)),
        [],
    )

    useEffect(() => {
        void reload()
    }, [reload])

    return { expenses, error, reload }
}
