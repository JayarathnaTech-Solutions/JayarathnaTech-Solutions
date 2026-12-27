export type ComputerSystem = 'linux' | 'mac' | 'windows'

export type ShellKind = 'unix' | 'windows'

/** A connected computer, from `agentComputers/{uid}`. */
export interface IAgentComputer {
  id: string
  name: string
  /** The connect code it used. */
  code: string
  system: ComputerSystem
  version: string
  /** Empty when the document has none. */
  lastSeenAt: string
  /** Absent when the document has none. */
  connectedAt?: string
}

export interface IAgentComputersState {
  /** Null until the server has answered. */
  computers: IAgentComputer[] | null
  /** The published bundle's version; null while unknown. */
  latestVersion: string | null
  hasFailed: boolean
}

export interface IConnectCode {
  code: string
  /** Milliseconds since 1970. */
  expiresAt: number
}

export interface IConnectComputerProps {
  open: boolean
  computers: IAgentComputer[]
  onClose: () => void
}

export interface IConnectCommandProps {
  code: string
  name: string
}

export interface IComputerRowProps {
  computer: IAgentComputer
  latestVersion: string | null
  onRemove: (computer: IAgentComputer) => void
}
