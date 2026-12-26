import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { addRows, type IPacketRow } from '../../../../lib/packetView'
import type { IAgentPackets } from '../../../../types'

const NEW_MS = 6000

interface IFeedOptions {
    documents: IAgentPackets[]
    /** The jobs shown. Rows of any other are dropped. */
    jobIds: string[]
    /** Nothing is still loading. */
    isReady: boolean
    /** Asked before new rows go in by themselves. */
    mayInsert: () => boolean
    /** Told just before they do, while the list is still as it was. */
    beforeInsert?: (rows: IPacketRow[]) => void
}

/**
 * The rows of a packet list. Those there at the start are shown; later ones go
 * in only when the reader is not in the way. A row of a job still shown goes
 * only if the script took it back.
 */
export const useFeed = ({ documents, jobIds, isReady, mayInsert, beforeInsert }: IFeedOptions) => {
    const [known, setKnown] = useState<IPacketRow[]>([])
    const [shown, setShown] = useState<Set<string> | null>(null)
    const [fresh, setFresh] = useState<Set<string>>(() => new Set())
    const timers = useRef<number[]>([])

    const isShownJob = (row: IPacketRow) => jobIds.includes(row.jobId)
    const kept = known.every(isShownJob) ? known : known.filter(isShownJob)
    const next = isReady ? addRows(kept, documents) : kept
    if (next !== known) setKnown(next)
    if (isReady && !shown) setShown(new Set(next.map((row) => row.key)))

    const waiting = shown ? known.filter((row) => !shown.has(row.key)) : []

    const insert = useCallback((rows: IPacketRow[], isMarked = true) => {
        const keys = rows.map((row) => row.key)
        setShown((previous) => new Set([...(previous ?? []), ...keys]))
        if (!isMarked) return
        setFresh((previous) => new Set([...previous, ...keys]))
        timers.current.push(
            window.setTimeout(
                () => setFresh((previous) => new Set([...previous].filter((key) => !keys.includes(key)))),
                NEW_MS,
            ),
        )
    }, [])

    useEffect(() => {
        const set = timers.current
        return () => set.forEach(window.clearTimeout)
    }, [])

    // Once for each update: waiting rows go in with the next one that finds the way clear.
    useLayoutEffect(() => {
        if (!isReady || !waiting.length) return
        // With nothing left to read there is no place to lose.
        if (known.some((row) => shown?.has(row.key)) && !mayInsert()) return
        beforeInsert?.(waiting)
        // Whether they may go in can only be read from the page as it stands.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        insert(waiting)
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only an update may move the list.
    }, [documents])

    return {
        /** Shown and waiting. */
        known,
        /** Null until the first packets have been read. */
        rows: shown ? known.filter((row) => shown.has(row.key)) : null,
        waiting,
        fresh,
        insert,
    }
}
