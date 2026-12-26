// Types for the tests, which TypeScript checks; the script itself is plain Node.
export interface IJobWrite {
    path: string
    data: Record<string, unknown>
    packets?: IJobWrite
}
export function jobFromHook(
    input: Record<string, unknown>,
    options: { now?: Date; wait: (milliseconds: number) => Promise<unknown> },
): Promise<IJobWrite | null>
export function findPastJobs(projects: string): Promise<IJobWrite[]>
