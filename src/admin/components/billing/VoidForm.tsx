import { useState, type FormEvent } from 'react'
import { FormFooter, TextArea } from './FormParts'
import { useSaving } from './useSaving'

interface VoidFormProps {
    number: string
    /** What voiding this document changes. */
    effect: string
    onVoid: (reason: string) => Promise<unknown>
    onCancel: () => void
}

export const VoidForm = ({ number, effect, onVoid, onCancel }: VoidFormProps) => {
    const [reason, setReason] = useState('')
    const { saving, problem, setProblem, save } = useSaving()

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        if (reason.trim() === '') {
            setProblem('Enter a reason. It is printed on the document.')
            return
        }
        void save(() => onVoid(reason.trim()))
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <p className="text-sm text-admin-body">
                {effect} {number} is kept, with a VOID seal. This can’t be undone.
            </p>
            <TextArea id="void-reason" label="Reason" value={reason} onChange={setReason} placeholder="Wrong amount" />
            <FormFooter problem={problem} saving={saving} submitLabel={`Void ${number}`} onCancel={onCancel} />
        </form>
    )
}
