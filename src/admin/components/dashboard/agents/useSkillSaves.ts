import { useCallback, useRef, useState } from 'react'
import type { AgentKey } from '../../../../types'
import type { ISkillSave, ISkillSaves, ISkillSavesState } from './props'

const SLOW_AFTER = 10_000

/** The ids still belonging to one write; a later write to an id takes it over. */
const rowsOf = (rows: ISkillSavesState['rows'], run: number) => Object.keys(rows).filter((id) => rows[id].run === run)

const patch = (state: ISkillSavesState, run: number, change: Partial<ISkillSave> | null): ISkillSavesState => {
    const rows = { ...state.rows }
    const bulk = { ...state.bulk }
    for (const id of rowsOf(rows, run)) {
        // A failed "all" is told once, above the list, so its rows just go back.
        if (!change || (change.phase === 'failed' && rows[id].isBulk)) delete rows[id]
        else rows[id] = { ...rows[id], ...change }
    }
    for (const agent of Object.keys(bulk) as AgentKey[]) {
        if (bulk[agent]?.run !== run) continue
        if (change) bulk[agent] = { ...bulk[agent], ...change }
        else delete bulk[agent]
    }
    return { rows, bulk }
}

/**
 * Skill writes that have not been answered, or were refused. Held above the
 * panel, so closing it or looking at Work does not lose them.
 */
export const useSkillSaves = (): ISkillSaves => {
    const [state, setState] = useState<ISkillSavesState>({ rows: {}, bulk: {} })
    const runs = useRef(0)

    // Stable, so that switching one skill does not render the other rows again.
    const save: ISkillSaves['save'] = useCallback(({ ids, isOn, setSkills, bulkAgent }) => {
        const run = (runs.current += 1)
        const entry: ISkillSave = { run, isOn, phase: 'saving', isBulk: Boolean(bulkAgent) }
        setState((previous) => ({
            rows: { ...previous.rows, ...Object.fromEntries(ids.map((id) => [id, entry])) },
            bulk: bulkAgent ? { ...previous.bulk, [bulkAgent]: entry } : previous.bulk,
        }))
        // Firestore waits while offline instead of failing, so this is not an error.
        const timer = setTimeout(() => setState((previous) => patch(previous, run, { phase: 'slow' })), SLOW_AFTER)
        const settle = (change: Partial<ISkillSave> | null) => {
            clearTimeout(timer)
            setState((previous) => patch(previous, run, change))
        }
        setSkills(ids, isOn).then(
            () => settle(null),
            () => settle({ phase: 'failed' }),
        )
    }, [])

    return { ...state, save }
}
