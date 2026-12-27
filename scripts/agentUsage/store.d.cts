export function createStore(
    client: { patch: (path: string, body: unknown, options?: { queryParams: URLSearchParams }) => Promise<unknown> },
    project: string,
    computer?: { uid: string } | null,
): {
    write: (path: string, data: Record<string, unknown>) => Promise<void>
    update: (path: string, data: Record<string, unknown>) => Promise<void>
    seen: (at: Date) => Promise<void>
}
export function stamp(
    path: string,
    data: Record<string, unknown>,
    computer: { uid: string } | null,
): Record<string, unknown>
