export function createStore(
    client: { patch: (path: string, body: unknown) => Promise<unknown> },
    project: string,
): { write: (path: string, data: Record<string, unknown>) => Promise<void> }
