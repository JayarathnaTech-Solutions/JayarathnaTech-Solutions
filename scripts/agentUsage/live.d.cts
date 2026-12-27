// Types for the tests, which TypeScript checks; the script itself is plain Node.
import type { IJobWrite } from './jobs.cjs'
import type { ISessionState } from './state.cjs'
export function createJobSaver(options: {
    save: (writes: IJobWrite[]) => Promise<unknown>
    savePackets?: (write: IJobWrite) => Promise<unknown>
}): (write: IJobWrite) => Promise<void>
export function handleHook(
    input: Record<string, unknown>,
    options: {
        state: ISessionState
        now?: Date
        wait: (milliseconds: number) => unknown
        save: (writes: IJobWrite[]) => Promise<unknown>
        savePackets?: (write: IJobWrite) => Promise<unknown>
        /** CLAUDE_PID as the hook got it. */
        claudePid?: string
    },
): Promise<boolean>
