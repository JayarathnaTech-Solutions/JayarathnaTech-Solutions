export function createReader(
    client: { get: (path: string, options: { resolveOnHTTPError: boolean }) => Promise<{ status: number; body: unknown }> },
    project: string,
): { readOff: () => Promise<string[]> }
