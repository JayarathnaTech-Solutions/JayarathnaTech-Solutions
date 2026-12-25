import type { ReactNode } from 'react'
import { adminFieldLabelClass, adminPrimaryButtonClass, adminSecondaryButtonClass, inputClass } from '../../../lib/ui'

interface TextInputProps {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    type?: 'text' | 'email' | 'tel' | 'date' | 'number'
    placeholder?: string
    /** A datalist to suggest values from. */
    listId?: string
}

interface TextAreaProps {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    placeholder?: string
}

interface SelectInputProps {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    options: { value: string; label: string }[]
}

interface SwitchInputProps {
    id: string
    label: string
    /** What the current choice means. */
    hint: string
    checked: boolean
    onChange: (checked: boolean) => void
}

interface FormFooterProps {
    problem: string | null
    saving: boolean
    submitLabel: string
    onCancel: () => void
}

const Labelled = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
    <div>
        <label htmlFor={id} className={adminFieldLabelClass}>
            {label}
        </label>
        {children}
    </div>
)

export const TextInput = ({ id, label, value, onChange, type = 'text', placeholder, listId }: TextInputProps) => (
    <Labelled id={id} label={label}>
        <input
            id={id}
            type={type}
            value={value}
            placeholder={placeholder}
            list={listId}
            step={type === 'number' ? 'any' : undefined}
            min={type === 'number' ? 0 : undefined}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
        />
    </Labelled>
)

export const TextArea = ({ id, label, value, onChange, placeholder }: TextAreaProps) => (
    <Labelled id={id} label={label}>
        <textarea
            id={id}
            rows={3}
            value={value}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
        />
    </Labelled>
)

export const SelectInput = ({ id, label, value, onChange, options }: SelectInputProps) => (
    <Labelled id={id} label={label}>
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    </Labelled>
)

/** The whole card is the label, so the switch has a large tap target. */
export const SwitchInput = ({ id, label, hint, checked, onChange }: SwitchInputProps) => (
    <label
        htmlFor={id}
        className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-admin-line-strong p-4"
    >
        <span>
            <span id={`${id}-label`} className="block text-sm font-medium text-white">
                {label}
            </span>
            <span id={`${id}-hint`} className="mt-0.5 block text-xs text-admin-body">
                {hint}
            </span>
        </span>
        <span className="relative mt-0.5 inline-flex shrink-0">
            <input
                id={id}
                type="checkbox"
                role="switch"
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                aria-labelledby={`${id}-label`}
                aria-describedby={`${id}-hint`}
                className="peer sr-only"
            />
            <span
                aria-hidden="true"
                className="h-6 w-11 rounded-full bg-admin-line-strong transition-colors peer-checked:bg-admin-accent-fill peer-focus-visible:ring-2 peer-focus-visible:ring-admin-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-admin-surface"
            />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 left-0.5 size-5 rounded-full bg-[#ffffff] transition-transform peer-checked:translate-x-5"
            />
        </span>
    </label>
)

export const FormFooter = ({ problem, saving, submitLabel, onCancel }: FormFooterProps) => (
    <>
        {problem && (
            <p role="alert" className="text-sm text-admin-danger">
                {problem}
            </p>
        )}
        <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onCancel} className={adminSecondaryButtonClass}>
                Cancel
            </button>
            <button type="submit" disabled={saving} className={adminPrimaryButtonClass}>
                {saving ? 'Saving…' : submitLabel}
            </button>
        </div>
    </>
)
