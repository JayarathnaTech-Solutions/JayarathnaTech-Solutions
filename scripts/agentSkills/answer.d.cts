export function answer(
    args: string[],
    stdin: string,
    deps: {
        catalogue: { id: string; agent: string; about: string }[]
        folder: string
        readOff: () => Promise<string[]>
        wait: (ms: number) => Promise<unknown>
    },
): Promise<string>
