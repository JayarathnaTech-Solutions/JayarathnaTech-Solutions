import { useEffect, useState } from 'react'
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { db, firebaseConfig } from '../firebase/config'
import { ADMIN_URL } from './siteInfo'
import type { ComputerSystem, IAgentComputer, IConnectCode, ShellKind } from '../types'

export const MAX_COMPUTER_NAME = 60

// The rules allow 15 minutes past the server's time; this computer's clock may run a little fast.
const CODE_LIFE_MS = 14 * 60_000

// The name goes inside double quotes in a shell command, so nothing a shell reads there.
// Marks and joiners are part of Sinhala and other scripts' letters.
const NAME_PATTERN = /^(?:[\p{L}\p{M}\p{N} ._-]|\u200C|\u200D)+$/u

export const isComputerName = (name: string) =>
  name.trim().length > 0 && name.length <= MAX_COMPUTER_NAME && NAME_PATTERN.test(name)

// public/connect.mjs saves this as the version until the team's files are in place.
const INSTALLING = 'installing'
const INSTALL_LIMIT_MS = 3 * 60_000

/** Null once installed; 'stalled' when it has taken too long. */
export const useInstallState = (computer: (IAgentComputer & { connectedAt?: string }) | undefined) => {
  const isInstalling = computer?.version === INSTALLING
  const deadline = isInstalling && computer.connectedAt ? Date.parse(computer.connectedAt) + INSTALL_LIMIT_MS : null
  const [passed, setPassed] = useState<number | null>(null)

  useEffect(() => {
    if (deadline === null) return
    const timer = setTimeout(() => setPassed(deadline), Math.max(0, deadline - Date.now()))
    return () => clearTimeout(timer)
  }, [deadline])

  if (!isInstalling) return null
  return deadline !== null && passed === deadline ? 'stalled' : 'installing'
}

export const agentComputerFromDoc = (snapshot: { id: string; data: () => unknown }): IAgentComputer & { connectedAt?: string } => {
  const data = (snapshot.data() ?? {}) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  const seen = data.lastSeenAt as { toDate?: () => Date } | undefined
  const connected = data.connectedAt as { toDate?: () => Date } | undefined
  const system: ComputerSystem = data.system === 'mac' || data.system === 'windows' ? data.system : 'linux'

  return {
    id: snapshot.id,
    name: text(data.name),
    code: text(data.code),
    system,
    version: text(data.version),
    lastSeenAt: seen?.toDate?.().toISOString() ?? '',
    connectedAt: connected?.toDate?.().toISOString(),
  }
}

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')

export const createConnectCode = async (name: string): Promise<IConnectCode> => {
  const code = newCode()
  const expiresAt = Date.now() + CODE_LIFE_MS
  await setDoc(doc(db, 'agentConnectCodes', code), { name, createdAt: serverTimestamp(), expiresAt: new Date(expiresAt) })
  return { code, expiresAt }
}

export const deleteConnectCode = (code: string) => deleteDoc(doc(db, 'agentConnectCodes', code))

export const deleteExpiredCodes = async () => {
  const snapshot = await getDocs(collection(db, 'agentConnectCodes'))
  const expired = snapshot.docs.filter((found) => found.data().expiresAt?.toDate() <= new Date())
  await Promise.all(expired.map((found) => deleteConnectCode(found.id)))
}

export const removeComputer = (id: string) => deleteDoc(doc(db, 'agentComputers', id))

export const connectCommand = (shell: ShellKind, code: string, name: string) => {
  const curl = shell === 'windows' ? 'curl.exe' : 'curl'
  const then = shell === 'windows' ? ';' : ' &&'
  return `${curl} -fsSL ${ADMIN_URL}/connect.mjs -o jt-connect.mjs${then} node jt-connect.mjs ${code} ${firebaseConfig.apiKey} "${name}"`
}

export const computerCommand = (system: ComputerSystem, action: 'update' | 'remove') =>
  system === 'windows'
    ? `node "$HOME\\.claude\\jayarathnatech-team\\connect.mjs" ${action}`
    : `node ~/.claude/jayarathnatech-team/connect.mjs ${action}`
