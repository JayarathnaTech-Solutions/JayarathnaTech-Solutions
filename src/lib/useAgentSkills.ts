import { useCallback, useEffect, useState } from 'react'
import { arrayRemove, arrayUnion, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../firebase/config'
import { offFromDoc } from './agentSkills'

const switches = () => doc(db, 'settings', 'agentSkills')

// Union and remove change only these ids, so two tabs don't undo each other.
const setSkills = async (ids: string[], isOn: boolean) => {
    if (!ids.length) return
    const off = isOn ? arrayRemove(...ids) : arrayUnion(...ids)
    await setDoc(switches(), { off, updatedAt: serverTimestamp() }, { merge: true })
}

/** The skills switched off, live. `off` is null while loading. */
export const useAgentSkills = () => {
    const [off, setOff] = useState<ReadonlySet<string> | null>(null)
    const [error, setError] = useState(false)
    const [isUnreachable, setIsUnreachable] = useState(false)
    // A listener that failed is dead: retrying means opening a new one.
    const [attempt, setAttempt] = useState(0)

    useEffect(
        () =>
            onSnapshot(
                switches(),
                // A server that confirms the document is missing changes only the metadata.
                { includeMetadataChanges: true },
                (snapshot) => {
                    // With no connection an empty cache looks just like "all on".
                    const isGuess = !snapshot.exists() && snapshot.metadata.fromCache
                    setIsUnreachable(isGuess)
                    if (!isGuess) setOff(offFromDoc(snapshot))
                },
                () => setError(true),
            ),
        [attempt],
    )

    const retry = useCallback(() => {
        setError(false)
        setIsUnreachable(false)
        setAttempt((previous) => previous + 1)
    }, [])

    return { off, error: error || isUnreachable, setSkills, retry }
}
