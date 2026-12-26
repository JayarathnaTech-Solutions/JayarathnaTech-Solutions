// Types for the tests, which TypeScript checks; the script itself is plain Node.
import type { ISessionState } from './state.cjs'
export function watch(options: {
    state: ISessionState
    sessionId: string
    transcript: string
    now?: () => number
    wait: (milliseconds: number) => Promise<unknown>
    update: (path: string, data: Record<string, unknown>) => Promise<unknown>
    savePackets?: (path: string, data: Record<string, unknown>) => Promise<unknown>
}): Promise<void>
