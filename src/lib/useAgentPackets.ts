import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase/config'
import { agentPacketsFromDoc } from './agentPackets'
import type { IAgentPacket, IAgentPackets } from '../types'

export interface IPacketsState {
    status: 'loading' | 'ready' | 'failed'
    /** Null when the job has no document. */
    data: IAgentPackets | null
    /** The last answer was from the cache: the server was not reached. */
    isOffline: boolean
}

type IArrival = (data: IAgentPackets, packets: IAgentPacket[]) => void

interface IEntry {
    state: IPacketsState
    stop: (() => void) | null
    /** Null until the server has answered, and again after a gap. */
    seen: Set<string> | null
    /** The server has answered this listener. */
    isAnswered: boolean
    /** When listening began to a job begun here, until its first answer. */
    newSince: number | null
}

// A first answer slower than this follows a gap, and is not news.
const FIRST_ANSWER_MS = 10_000

const LOADING: IPacketsState = { status: 'loading', data: null, isOffline: false }

/**
 * The live `agentPackets` documents, one listener each, read with
 * useSyncExternalStore so that only what shows a job re-renders with it.
 */
export const createPacketStore = () => {
    const entries = new Map<string, IEntry>()
    const subscribers = new Set<() => void>()
    let version = 0
    let gapAt = 0
    const arrivals = new Set<IArrival>()

    const change = (entry: IEntry, state: IPacketsState) => {
        entry.state = state
        version += 1
        subscribers.forEach((notify) => notify())
    }

    // Whatever comes in the next answer from the server happened during the gap.
    const forget = () => {
        gapAt = Date.now()
        entries.forEach((entry) => {
            entry.seen = null
            entry.newSince = null
        })
    }

    // A job begun before this moment has had packets that went unseen.
    const markGap = () => {
        gapAt = Date.now()
    }

    const open = (id: string, entry: IEntry) => {
        entry.seen = null
        entry.isAnswered = false
        entry.stop = onSnapshot(
            doc(db, 'agentPackets', id),
            // Without these, nothing says that the connection was lost or is back.
            { includeMetadataChanges: true },
            (snapshot) => {
                const data = agentPacketsFromDoc(snapshot)
                const isOffline = snapshot.metadata.fromCache
                // Lost after it was there; a first look in the cache is not that.
                if (isOffline && entry.isAnswered) {
                    markGap()
                    entry.newSince = null
                }
                // With no connection a missing document only means "not in the cache".
                if (isOffline && !data) {
                    entry.seen = null
                    change(entry, { ...entry.state, isOffline })
                    return
                }
                let known = entry.seen
                if (!isOffline) {
                    // For a job begun here, all that the first answer holds is new.
                    const isNews = entry.newSince !== null && Date.now() - entry.newSince < FIRST_ANSWER_MS
                    if (!known && isNews) known = new Set()
                    entry.newSince = null
                    entry.isAnswered = true
                }
                entry.seen = isOffline ? null : new Set(data?.packets.map((packet) => packet.id))
                change(entry, { status: 'ready', data, isOffline })
                if (!known || !data || isOffline || document.hidden) return
                const fresh = data.packets.filter((packet) => !known.has(packet.id))
                if (fresh.length) arrivals.forEach((tell) => tell(data, fresh))
            },
            () => {
                entry.stop = null
                change(entry, { ...entry.state, status: 'failed', isOffline: false })
            },
        )
    }

    const close = (entry: IEntry) => {
        entry.stop?.()
        entry.stop = null
    }

    return {
        /**
         * Listens to exactly these. What was read is kept after a listener
         * closes. `startedHere` has when a job begun after the view opened did so.
         */
        want: (ids: string[], startedHere: Record<string, number> = {}) => {
            // Adding the same function twice adds it once.
            window.addEventListener('offline', forget)
            window.addEventListener('online', markGap)
            entries.forEach((entry, id) => {
                if (!ids.includes(id)) close(entry)
            })
            ids.forEach((id) => {
                const entry = entries.get(id) ?? {
                    state: LOADING,
                    stop: null,
                    seen: null,
                    isAnswered: false,
                    newSince: startedHere[id] > gapAt ? Date.now() : null,
                }
                if (entry.stop) return
                entries.set(id, entry)
                // A failed one stays failed until "Try again".
                if (entry.state.status === 'failed') return
                open(id, entry)
            })
        },
        retry: (ids: string[]) =>
            ids.forEach((id) => {
                const entry = entries.get(id)
                if (!entry || entry.stop) return
                change(entry, LOADING)
                open(id, entry)
            }),
        close: () => {
            window.removeEventListener('offline', forget)
            window.removeEventListener('online', markGap)
            entries.forEach(close)
        },
        /** Goes up with every change. */
        version: () => version,
        get: (id: string): IPacketsState => entries.get(id)?.state ?? LOADING,
        /** Only a listener that is open can tell. */
        isOffline: () => [...entries.values()].some((entry) => entry.stop && entry.state.isOffline),
        subscribe: (notify: () => void) => {
            subscribers.add(notify)
            return () => {
                subscribers.delete(notify)
            }
        },
        /** Packets that reached us after loading, while connected and on screen. */
        onArrive: (tell: IArrival) => {
            arrivals.add(tell)
            return () => {
                arrivals.delete(tell)
            }
        },
    }
}

export type IPacketStore = ReturnType<typeof createPacketStore>

/** Listens to the packets of these jobs, and no others, while mounted. */
export const useAgentPackets = (ids: string[], startedHere: Record<string, number> = {}) => {
    const [store] = useState(createPacketStore)
    const key = [...new Set(ids)].sort().join(' ')

    useEffect(() => store.close, [store])
    // Read only when a listener is first opened, which is when `key` changes.
    const started = useRef(startedHere)
    useEffect(() => {
        started.current = startedHere
    })
    useEffect(() => store.want(key ? key.split(' ') : [], started.current), [store, key])

    return store
}

/** These jobs' states, in the same order. */
export const usePacketStates = (store: IPacketStore, ids: string[]) => {
    const version = useSyncExternalStore(store.subscribe, store.version)
    const key = ids.join(' ')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` stands for the store's contents.
    return useMemo(() => (key ? key.split(' ').map(store.get) : []), [store, key, version])
}

const LOST_AFTER_MS = 10_000

const subscribeToNetwork = (notify: () => void) => {
    window.addEventListener('online', notify)
    window.addEventListener('offline', notify)
    return () => {
        window.removeEventListener('online', notify)
        window.removeEventListener('offline', notify)
    }
}

/** When the connection dropped, once it has been gone for 10 seconds; else null. */
export const useLostSince = (store: IPacketStore) => {
    const isOnline = useSyncExternalStore(subscribeToNetwork, () => navigator.onLine)
    const isUnanswered = useSyncExternalStore(store.subscribe, store.isOffline)
    const isDown = !isOnline || isUnanswered
    const [since, setSince] = useState<Date | null>(null)

    if (!isDown && since) setSince(null)

    useEffect(() => {
        if (!isDown) return
        const droppedAt = new Date()
        const timer = window.setTimeout(() => setSince(droppedAt), LOST_AFTER_MS)
        return () => window.clearTimeout(timer)
    }, [isDown])

    return isDown ? since : null
}
