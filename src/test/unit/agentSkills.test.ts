import { describe, expect, it } from '@jest/globals'
import catalogue from '../../content/agentSkills.json'
import { offFromDoc, skillsOf } from '../../lib/agentSkills'

const AGENTS = ['ashen', 'senuri', 'kavindu', 'tharindu', 'nethmi', 'isuru', 'ruwan', 'dilini', 'sachini', 'chamodi'] as const
// Reads of more at once are not counted: MOST_SKILLS_AT_ONCE in scripts/agentUsage/packets.cjs.
const LARGEST_GROUP = 20

describe('the skill catalogue', () => {
    it('has unique ids', () => {
        const ids = catalogue.map(({ id }) => id)

        const unique = new Set(ids)

        expect(unique.size).toBe(ids.length)
    })

    it('names only known agents', () => {
        const unknown = catalogue.filter(({ agent }) => !AGENTS.some((known) => known === agent))

        expect(unknown).toEqual([])
    })

    it.each(AGENTS)('has at least 100 skills for %s', (agent) => {
        const skills = skillsOf(agent)

        expect(skills.length).toBeGreaterThanOrEqual(100)
    })

    it('marks only Laravel skills as needing a kind of project', () => {
        const other = catalogue.filter((skill) => 'only' in skill && skill.only !== 'laravel')

        expect(other).toEqual([])
    })

    it.each(AGENTS)('has no group too large to read at once for %s', (agent) => {
        const sizes = new Map<string, number>()
        for (const { group, only } of skillsOf(agent)) {
            const name = group ?? only ?? 'core'
            sizes.set(name, (sizes.get(name) ?? 0) + 1)
        }

        const tooLarge = [...sizes].filter(([, size]) => size > LARGEST_GROUP)

        expect(tooLarge).toEqual([])
    })

    it('names every repo as owner/name', () => {
        const repos = catalogue.flatMap((skill) => ('repo' in skill ? [skill.repo] : []))

        const wrong = repos.filter((repo) => !/^[\w.-]+\/[\w.-]+$/.test(repo ?? ''))

        expect(wrong).toEqual([])
    })
})

describe('skillsOf', () => {
    it("gives only that agent's skills", () => {
        const skills = skillsOf('kavindu')

        expect(new Set(skills.map(({ agent }) => agent))).toEqual(new Set(['kavindu']))
    })
})

describe('offFromDoc', () => {
    const snapshot = (data?: object) => ({ data: () => data }) as never

    it.each([
        ['a missing document', undefined, []],
        ['no off', {}, []],
        ['an off that is not a list', { off: 'vue' }, []],
        ['ids among other values', { off: ['vue', 3, null] }, ['vue']],
    ])('reads %s', (_what, data, expected) => {
        const off = offFromDoc(snapshot(data))

        expect([...off]).toEqual(expected)
    })
})
