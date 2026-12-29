export function answer(
    args: string[],
    stdin: string,
    deps: {
        catalogue: { id: string; agent: string; about: string; only?: string; group?: string }[]
        folder: string
        readOff: () => Promise<string[]>
        wait: (ms: number) => Promise<unknown>
        /** Where `list` was run from. */
        cwd?: string
    },
): Promise<string>
