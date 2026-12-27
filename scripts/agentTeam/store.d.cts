/// <reference types="node" />

export interface IStore {
    publishedVersion(): Promise<string | null>
    ids(): Promise<string[]>
    write(target: string, data: Record<string, unknown>): Promise<void>
    remove(target: string): Promise<void>
}

export function createStore(client: unknown, project: string): IStore
