export function createStore(
    client: { patch: (path: string, body: unknown, options?: { queryParams: URLSearchParams }) => Promise<unknown> },
    project: string,
): {
    write: (path: string, data: Record<string, unknown>) => Promise<void>
    update: (path: string, data: Record<string, unknown>) => Promise<void>
}
