import { useCallback, useEffect, useState } from 'react'
import { loadWork } from './work'
import type { IWorkItem } from '../types'

/** Every work item; `items` is null while loading or after a failed load. */
export const useWork = () => {
    const [items, setItems] = useState<IWorkItem[] | null>(null)
    const [error, setError] = useState(false)

    const reload = useCallback(
        () =>
            loadWork()
                .then((loaded) => {
                    setItems(loaded)
                    setError(false)
                })
                .catch(() => setError(true)),
        [],
    )

    useEffect(() => {
        void reload()
    }, [reload])

    return { items, error, reload }
}
