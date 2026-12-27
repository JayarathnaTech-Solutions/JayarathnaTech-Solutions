// Types for the tests, which TypeScript checks; the script itself is plain Node.
import type { IJobWrite } from './jobs.cjs'
import type { ISessionState } from './state.cjs'
export function watch(options: {
    state: ISessionState
    sessionId: string
    transcript: string
    now?: () => number
    wait: (milliseconds: number) => Promise<unknown>
    update: (path: string, data: Record<string, unknown>) => Promise<unknown>
    /** Saves a job that was cut off as done. Rejects if it couldn't, to be tried again. */
    saveFinished?: (write: IJobWrite) => Promise<unknown>
    isAlive?: (pid: number) => boolean
    savePackets?: (path: string, data: Record<string, unknown>) => Promise<unknown>
}): Promise<void>
