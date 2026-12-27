/// <reference types="node" />

export const PART_BYTES: number

export function bundleVersion(folders: { pluginDir: string; teamDir: string; repoDir: string }): string

export function buildBundle(folders: { pluginDir: string; teamDir: string; repoDir: string }): {
    version: string
    compressed: Buffer
    parts: Buffer[]
    sha256: string
    fileCount: number
    size: number
    teamRoot: string
}
