export function checkReview(review: unknown, files: { filename: string; patch?: string }[]): string[]
export function post(
    args: string[],
    deps: {
        run: (program: string, args: string[], options?: { input?: string }) => Promise<string>
        readFile: (file: string) => Promise<string>
        wait: (ms: number) => Promise<unknown>
        now: () => number
        cwd: string
    },
): Promise<{ ok: boolean; message: string }>
