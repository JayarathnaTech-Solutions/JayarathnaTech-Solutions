export function check(probes: {
    nodeVersion: string
    readSettings: () => unknown
    isGhSignedIn: () => boolean
    publishedVersion: () => Promise<string | null>
    localVersion: () => string
}): Promise<{ isReady: boolean; lines: string[] }>
