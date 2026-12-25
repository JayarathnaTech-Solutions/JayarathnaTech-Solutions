import { useState, type FormEvent } from 'react'
import { createWork, updateWork } from '../../../lib/work'
import { canAssignWork, canEditWork } from '../../../lib/workFlow'
import { adminFieldLabelClass, inputClass } from '../../../lib/ui'
import { FormFooter, SelectInput } from '../billing/FormParts'
import { useSaving } from '../billing/useSaving'
import { AssigneePicker } from './AssigneePicker'
import { kindLabels, severityLabels } from './workLabels'
import type { IWorkFormProps, IWorkInput, WorkKind, WorkSeverity } from '../../../types'

const PROJECT_LIST_ID = 'work-projects'

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))

const blankInput: IWorkInput = {
    kind: 'task',
    title: '',
    project: '',
    details: '',
    link: '',
    severity: 'minor',
    version: '',
    rollback: '',
    assignee: '',
    assigneeName: '',
}

const hasLink = (kind: WorkKind) => kind === 'design' || kind === 'release'

// A new item carries nothing typed into fields its kind doesn't show.
const onlyForKind = (input: IWorkInput): IWorkInput => ({
    ...input,
    link: hasLink(input.kind) ? input.link : '',
    severity: input.kind === 'bug' ? input.severity : '',
    version: input.kind === 'release' ? input.version : '',
    rollback: input.kind === 'release' ? input.rollback : '',
})

export const WorkForm = ({ item, staff, projects, onSaved, onCancel }: IWorkFormProps) => {
    const [input, setInput] = useState<IWorkInput>(() => {
        if (!item) {
            // Those who can't hand out work take a new item themselves unless they untick it.
            if (canAssignWork(staff.role)) return blankInput
            return { ...blankInput, assignee: staff.email, assigneeName: staff.name }
        }
        const { kind, title, project, details, link, severity, version, rollback, assignee, assigneeName } = item
        return { kind, title, project, details, link, severity, version, rollback, assignee, assigneeName }
    })
    const { saving, problem, setProblem, save } = useSaving()
    const contentLocked = item !== null && !canEditWork(item, staff)

    const change = (changes: Partial<IWorkInput>) => setInput((current) => ({ ...current, ...changes }))

    const field = (id: keyof IWorkInput, label: string, maxLength: number, rows?: number) => {
        const shared = {
            id: `work-${id}`,
            value: input[id],
            maxLength,
            className: inputClass,
            onChange: (event: { target: { value: string } }) => change({ [id]: event.target.value }),
        }

        return (
            <div>
                <label htmlFor={shared.id} className={adminFieldLabelClass}>
                    {label}
                </label>
                {rows ? <textarea rows={rows} {...shared} /> : <input type="text" list={id === 'project' ? PROJECT_LIST_ID : undefined} {...shared} />}
            </div>
        )
    }

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault()
        const entered = item ? input : onlyForKind(input)
        if (!contentLocked && entered.title.trim() === '') {
            setProblem('Enter a title.')
            return
        }
        if (!contentLocked && entered.link.trim() !== '' && !entered.link.trim().startsWith('https://')) {
            setProblem('The link must start with https://')
            return
        }
        void save(async () => {
            if (item) await updateWork(item.id, entered)
            else await createWork(entered, staff)
            onSaved(entered.assignee)
        })
    }

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {contentLocked && <p className="text-sm text-admin-body">Only the assignee can change now.</p>}
            <fieldset disabled={contentLocked} className="min-w-0 space-y-5">
                {!item && (
                    <SelectInput
                        id="work-kind"
                        label="Kind"
                        value={input.kind}
                        onChange={(kind) => change({ kind: kind as WorkKind })}
                        options={options(kindLabels)}
                    />
                )}
                {field('title', 'Title', 200)}
                {field('project', 'Project (optional)', 200)}
                <datalist id={PROJECT_LIST_ID}>
                    {projects.map((project) => (
                        <option key={project} value={project} />
                    ))}
                </datalist>
                {field('details', input.kind === 'bug' ? 'Steps, expected and actual' : 'Details', 4000, 5)}
                {input.kind === 'bug' && (
                    <SelectInput
                        id="work-severity"
                        label="Severity"
                        value={input.severity}
                        onChange={(severity) => change({ severity: severity as WorkSeverity })}
                        options={options(severityLabels)}
                    />
                )}
                {input.kind === 'release' && field('version', 'Version', 50)}
                {input.kind === 'release' && field('rollback', 'How to go back', 1000, 3)}
                {hasLink(input.kind) && field('link', 'Link (optional)', 500)}
            </fieldset>

            {canAssignWork(staff.role) ? (
                <AssigneePicker
                    assignee={input.assignee}
                    assigneeName={input.assigneeName}
                    onChange={(assignee, assigneeName) => change({ assignee, assigneeName })}
                />
            ) : (
                !item && (
                    <label className="flex items-center gap-2 text-sm text-admin-body">
                        <input
                            type="checkbox"
                            checked={input.assignee === staff.email}
                            onChange={(event) =>
                                change(
                                    event.target.checked
                                        ? { assignee: staff.email, assigneeName: staff.name }
                                        : { assignee: '', assigneeName: '' },
                                )
                            }
                        />
                        Assign it to me
                    </label>
                )
            )}

            <FormFooter problem={problem} saving={saving} submitLabel="Save" onCancel={onCancel} />
        </form>
    )
}
