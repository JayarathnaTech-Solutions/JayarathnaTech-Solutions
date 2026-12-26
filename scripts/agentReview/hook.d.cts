export function answerHook(
    stdin: string,
    deps: { run: (program: string, args: string[]) => Promise<string> },
): Promise<string>
