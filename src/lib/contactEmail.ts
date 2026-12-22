const ENDPOINT = 'https://api.web3forms.com/submit'
const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_ACCESS_KEY as string
const TIMEOUT_MS = 20_000

/** Emails a website enquiry to the company inbox. Rejects when it was not accepted. */
export const sendContactEmail = async (fields: FormData): Promise<void> => {
    fields.append('access_key', ACCESS_KEY)

    const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: fields,
        signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const result = (await response.json()) as { success?: boolean }

    if (!result.success) throw new Error('Web3Forms refused the message')
}
