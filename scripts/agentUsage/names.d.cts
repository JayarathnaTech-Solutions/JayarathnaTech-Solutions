// Types for the tests, which TypeScript checks; the script itself is plain Node.
export interface INames {
    rootOf: (folder: unknown) => string | null
    path: (file: unknown, root: string | null, cwd?: string) => string
    command: (command: unknown) => string
    host: (address: unknown) => string
    skill: (skill: unknown) => string
}
export function createNames(options?: {
    isRepository?: (folder: string) => boolean
    real?: (file: string) => string
}): INames
export const OUTSIDE: string
