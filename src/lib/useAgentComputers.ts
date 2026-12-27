import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase/config'
import { agentComputerFromDoc, deleteExpiredCodes } from './agentComputers'
import type { IAgentComputer, IAgentComputersState } from '../types'

export const useAgentComputers = (): IAgentComputersState => {
  const [computers, setComputers] = useState<IAgentComputer[] | null>(null)
  const [latestVersion, setLatestVersion] = useState<string | null>(null)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    // Tidying only: a code left behind has already stopped working.
    deleteExpiredCodes().catch(() => {})

    const stopComputers = onSnapshot(
      collection(db, 'agentComputers'),
      { includeMetadataChanges: true },
      (snapshot) => {
        // An empty cache says nothing about what the server holds.
        if (snapshot.metadata.fromCache && snapshot.docs.length === 0) return
        setComputers(snapshot.docs.map(agentComputerFromDoc).sort((a, b) => a.name.localeCompare(b.name)))
      },
      () => setHasFailed(true),
    )
    const stopBundle = onSnapshot(
      doc(db, 'agentBundle', 'current'),
      {},
      (snapshot) => setLatestVersion(snapshot.exists() ? String(snapshot.data().version) : null),
      // Without it no computer is called older.
      () => setLatestVersion(null),
    )

    return () => {
      stopComputers()
      stopBundle()
    }
  }, [])

  return { computers, latestVersion, hasFailed }
}
