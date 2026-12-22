import { useState } from 'react'
import { BillingError } from '../../../lib/billing'

/** Runs a save once at a time and keeps the reason it failed, if it did. */
export const useSaving = () => {
    const [saving, setSaving] = useState(false)
    const [problem, setProblem] = useState<string | null>(null)

    const save = async (action: () => Promise<unknown>) => {
        setSaving(true)
        setProblem(null)
        try {
            await action()
        } catch (error) {
            setProblem(error instanceof BillingError ? error.message : 'Couldn’t save. Check your connection and try again.')
        } finally {
            setSaving(false)
        }
    }

    return { saving, problem, setProblem, save }
}
