/// <reference types="node" />

export function publish(
    bundle: { version: string; sha256: string; parts: Buffer[] },
    store: import('./store.cjs').IStore,
    now?: Date,
): Promise<{ isUnchanged: boolean; deleted: number }>
