// Ruwan has 150 skills: what a row shows, and that switching one stays quick.
import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SkillsView } from '../../admin/components/dashboard/agents/SkillsView'
import { skillName } from '../../admin/components/dashboard/agents/skillName'
import { useSkillSaves } from '../../admin/components/dashboard/agents/useSkillSaves'
import { useAgentSkills } from '../../lib/useAgentSkills'
import type { IAgentSkill } from '../../types'

const mockRowRendered = jest.fn()

jest.mock('../../admin/components/dashboard/agents/skillName', () => {
    const actual = jest.requireActual<typeof import('../../admin/components/dashboard/agents/skillName')>(
        '../../admin/components/dashboard/agents/skillName',
    )
    return {
        skillName: (id: string) => {
            mockRowRendered(id)
            return actual.skillName(id)
        },
    }
})
jest.mock('../../lib/useAgentSkills', () => ({ useAgentSkills: jest.fn() }))
jest.mock('../../lib/agentSkills', () => ({
    skillsOf: () => mockSkills,
}))

const mockSkills: IAgentSkill[] = [
    { id: 'ruwan/eloquent', agent: 'ruwan', about: 'Load related records', only: 'laravel', repo: 'sample/repo', stars: 3000 },
    { id: 'ruwan/api-design', agent: 'ruwan', about: 'Clear addresses' },
]

const setSkills = jest.fn<(ids: string[], isOn: boolean) => Promise<void>>(async () => undefined)
const off: ReadonlySet<string> = new Set()

const View = () => <SkillsView agent="ruwan" saves={useSkillSaves()} focusTarget={{ current: null }} />

const switchOf = (id: string) => screen.getByRole('switch', { name: skillName(id) })

describe('Skill rows', () => {
    beforeEach(() => {
        jest.mocked(useAgentSkills).mockReturnValue({ off, error: false, setSkills, retry: jest.fn() })
    })

    it('says a Laravel skill is for Laravel projects only, to the eye and to a screen reader', () => {
        render(<View />)

        const toggle = switchOf('ruwan/eloquent')

        expect(toggle.closest('li')).toHaveTextContent('Laravel projects only')
        expect(toggle).toHaveAccessibleDescription('Load related records Laravel projects only')
    })

    it('says nothing of the kind on other skills', () => {
        render(<View />)

        const row = switchOf('ruwan/api-design').closest('li')

        expect(row).not.toHaveTextContent('Laravel projects only')
    })

    it('renders only the switched row again when one is switched', async () => {
        const user = userEvent.setup()
        render(<View />)
        const toggle = switchOf('ruwan/eloquent')
        mockRowRendered.mockClear()

        await user.click(toggle)

        expect(setSkills).toHaveBeenCalledWith(['ruwan/eloquent'], false)
        expect(mockRowRendered).not.toHaveBeenCalledWith('ruwan/api-design')
    })
})
