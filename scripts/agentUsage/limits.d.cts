export interface IClaudeAccount {
    uuid: string
    email: string
}
export function accountOf(env: Record<string, string | undefined>, home: string): IClaudeAccount | null
export function limitsWrite(
    limits: Record<string, unknown>,
    account: IClaudeAccount,
    computer: { uid: string } | null,
    now: Date,
): { path: string; data: Record<string, unknown> }
export function isSeenDue(folder: string, now: number): boolean
export function markSeen(folder: string, now: number): void
