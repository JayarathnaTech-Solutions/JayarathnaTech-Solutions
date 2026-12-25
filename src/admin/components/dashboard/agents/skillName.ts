const WORDS: Record<string, string> = {
    api: 'API',
    cd: 'CD',
    ci: 'CI',
    cli: 'CLI',
    eng: 'engineering',
    firebase: 'Firebase',
    firestore: 'Firestore',
    gha: 'GitHub Actions',
    git: 'Git',
    github: 'GitHub',
    actions: 'Actions',
    javascript: 'JavaScript',
    jest: 'Jest',
    nextjs: 'Next.js',
    nodejs: 'Node.js',
    perf: 'performance',
    playwright: 'Playwright',
    postgres: 'Postgres',
    postgresql: 'PostgreSQL',
    react: 'React',
    supabase: 'Supabase',
    tailwind: 'Tailwind',
    typescript: 'TypeScript',
    ui: 'UI',
    ux: 'UX',
    wcag: 'WCAG',
    xls: 'Excel',
}

/** A skill's id as words, for people; agents' reports use the id itself. */
export const skillName = (id: string) => {
    const words = id
        .split('-')
        .map((word) => (Object.hasOwn(WORDS, word) ? WORDS[word] : word))
        .join(' ')
    return words.charAt(0).toUpperCase() + words.slice(1)
}
