export interface IComputer {
    uid: string
}
export interface IClientOptions {
    queryParams?: URLSearchParams
    resolveOnHTTPError?: boolean
}
export interface IClient {
    get: (path: string, options?: IClientOptions) => Promise<{ status: number; body: unknown }>
    patch: (path: string, body: unknown, options?: IClientOptions) => Promise<{ status: number; body: unknown }>
}
export function readComputer(root: string): IComputer | null
export function connect(options: {
    root: string
    project: string
    fetch?: typeof fetch
}): Promise<{ client: IClient; computer: IComputer | null }>
