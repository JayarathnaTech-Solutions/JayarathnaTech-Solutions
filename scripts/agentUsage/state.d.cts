// Types for the tests, which TypeScript checks; the script itself is plain Node.
export interface ICeoState {
    isWorking?: boolean
    isSaved?: boolean
    /** When the newest prompt came, in milliseconds. */
    since?: number
    /** The Claude process the work runs in. */
    claudePid?: number
}
export interface ISessionState {
    startAgent: (id: string, info: object) => void
    stopAgent: (id: string) => void
    agent: (id: string) => object | null
    runningAgents: () => [string, object][]
    ceo: () => ICeoState | null
    setCeo: (ceo: ICeoState) => void
    takeLock: () => boolean
    beat: () => boolean
    releaseLock: () => void
}
export function openSession(
    root: string,
    sessionId: string,
    options?: { pid?: number; now?: () => number; isAlive?: (pid: number) => boolean },
): ISessionState
