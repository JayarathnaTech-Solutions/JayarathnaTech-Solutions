// Types for the tests, which TypeScript checks; the script itself is plain Node.
import type { ICollected, ITranscriptFigures } from './parse.cjs'
export function createFollower(
    file: string,
    options?: { isCeo?: boolean },
): { read: () => Promise<{ isChanged: boolean; figures: ITranscriptFigures; packets: ICollected }> }
