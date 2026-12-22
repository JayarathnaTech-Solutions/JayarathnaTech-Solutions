import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Seo } from '../components/Seo'
import { JsonLd } from '../components/JsonLd'
import { buildBreadcrumbSchema, siteContact } from '../lib/siteInfo'
import { staggerItem, staggerContainer, itemTransition } from '../lib/motion'
import { sitePhotos } from '../lib/sitePhotos'
import { containerClass, primaryButtonClass, publicInputClass, textLinkClass } from '../lib/ui'
import { createContactMessage } from '../lib/firestore'

const WEB3FORMS_ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_ACCESS_KEY as string

const contactDetails = [
    { label: 'Email', value: siteContact.email, href: `mailto:${siteContact.email}` },
    { label: 'Phone', value: siteContact.phone, href: `tel:${siteContact.phone.replace(/\s+/g, '')}` },
    { label: 'Location', value: siteContact.location },
]

const Info = () => (
    <motion.div initial="hidden" animate="visible" variants={staggerContainer}>
        <motion.h1
            variants={staggerItem}
            transition={itemTransition}
            className="text-5xl leading-none font-bold tracking-[-0.04em] text-balance sm:text-7xl"
        >
            Tell us about your project
        </motion.h1>

        <motion.p variants={staggerItem} transition={itemTransition} className="mt-6 max-w-md text-lg text-white/80">
            A few lines are enough to start. We reply within 1-2 business days.
        </motion.p>

        <motion.dl
            variants={staggerItem}
            transition={itemTransition}
            className="mt-12 max-w-md divide-y divide-white/20 border-y border-white/20"
        >
            {contactDetails.map((detail) => (
                <div key={detail.label} className="flex flex-wrap justify-between gap-x-6 py-4">
                    <dt className="text-white/75">{detail.label}</dt>
                    <dd className="font-medium">
                        {detail.href ? (
                            <a href={detail.href} className="underline-offset-4 hover:underline">
                                {detail.value}
                            </a>
                        ) : (
                            detail.value
                        )}
                    </dd>
                </div>
            ))}
        </motion.dl>
    </motion.div>
)

function Field({
    label,
    name,
    type,
    placeholder,
    required,
}: {
    label: string
    name: string
    type: string
    placeholder: string
    required?: boolean
}) {
    return (
        <div>
            <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-ink">
                {label}
            </label>
            <input
                id={name}
                name={name}
                type={type}
                placeholder={placeholder}
                required={required}
                className={publicInputClass}
            />
        </div>
    )
}

type Status = 'idle' | 'submitting' | 'success' | 'error'

function SuccessState({ onReset }: { onReset: () => void }) {
    return (
        <div className="flex flex-col items-center py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-ink">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
                </svg>
            </div>
            <h3 className="mt-4 text-lg font-semibold">Message sent</h3>
            <p className="mt-2 text-sm text-dusk">
                Thanks for reaching out — we&rsquo;ll get back to you within 1-2 business days.
            </p>
            <button
                type="button"
                onClick={onReset}
                className={`mt-6 ${textLinkClass}`}
            >
                Send another message
            </button>
        </div>
    )
}

function ContactForm() {
    const [status, setStatus] = useState<Status>('idle')

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setStatus('submitting')

        const form = event.currentTarget
        const formData = new FormData(form)
        const name = String(formData.get('name') ?? '').trim()
        const email = String(formData.get('email') ?? '').trim()
        const phone = String(formData.get('phone') ?? '').trim()
        const message = String(formData.get('message') ?? '').trim()

        formData.append('access_key', WEB3FORMS_ACCESS_KEY)

        try {
            const response = await fetch('https://api.web3forms.com/submit', {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: formData,
            })
            const result = await response.json()

            if (result.success) {
                form.reset()
                setStatus('success')
                void createContactMessage({
                    name,
                    email,
                    phone,
                    message,
                    source: 'contact-form',
                }).catch(() => {})
            } else {
                setStatus('error')
            }
        } catch {
            setStatus('error')
        }
    }

    return (
        <motion.div
            className="self-start rounded-2xl bg-white p-6 text-ink sm:p-8"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        >
            {status === 'success' ? (
                <SuccessState onReset={() => setStatus('idle')} />
            ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                    <input type="checkbox" name="botcheck" className="hidden" tabIndex={-1} autoComplete="off" />

                    <Field label="Name" name="name" type="text" placeholder="Your full name" required />
                    <Field label="Email" name="email" type="email" placeholder="your.email@example.com" required />
                    <Field label="Phone" name="phone" type="tel" placeholder="Your phone number" required />

                    <div>
                        <label htmlFor="message" className="mb-1.5 block text-sm font-medium text-ink">
                            Message
                        </label>
                        <textarea
                            id="message"
                            name="message"
                            rows={5}
                            placeholder="Tell us about your project..."
                            required
                            className={publicInputClass}
                        />
                    </div>

                    {status === 'error' && (
                        <p className="text-sm text-red-700">Something went wrong — please try again.</p>
                    )}

                    <button
                        type="submit"
                        disabled={status === 'submitting'}
                        className={`${primaryButtonClass} w-full`}
                    >
                        {status === 'submitting' ? 'Sending…' : 'Send Message'}
                    </button>
                </form>
            )}
        </motion.div>
    )
}

export function Contact() {
    return (
        <>
            <Seo
                title="Contact Us — Software Company in Sri Lanka | JayarathnaTech Solutions"
                description="Get in touch with JayarathnaTech Solutions, a software company in Negombo, Sri Lanka, working with clients across Sri Lanka and around the world."
            />
            <JsonLd
                id="breadcrumb"
                data={buildBreadcrumbSchema([
                    { name: 'Home', url: '/' },
                    { name: 'Contact', url: '/contact' },
                ])}
            />

            <section className="relative isolate overflow-hidden bg-night text-white">
                <img
                    src={sitePhotos.hillDawn.src}
                    srcSet={sitePhotos.hillDawn.srcSet}
                    sizes="100vw"
                    alt=""
                    className="absolute inset-0 -z-10 h-full w-full object-cover"
                />
                <div className="absolute inset-0 -z-10 bg-night/45" />
                <div
                    className={`${containerClass} grid gap-14 pt-[calc(var(--nav-bottom)+4rem)] pb-20 sm:pb-28 lg:grid-cols-2 lg:gap-20`}
                >
                    <Info />
                    <ContactForm />
                </div>
            </section>
        </>
    )
}
