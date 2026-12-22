import { Link } from 'react-router'
import { motion } from 'motion/react'
import { Seo } from '../components/Seo'
import { JsonLd } from '../components/JsonLd'
import { CtaBanner } from '../components/CtaBanner'
import { StaggerGroup } from '../components/motion'
import { PageHero } from '../components/PageHero'
import { SectionHeading } from '../components/SectionHeading'
import { staggerItem, itemTransition } from '../lib/motion'
import { services } from '../lib/services'
import { buildBreadcrumbSchema, SITE_URL } from '../lib/siteInfo'
import { sitePhotos } from '../lib/sitePhotos'
import { containerClass, primaryButtonClass, textLinkClass } from '../lib/ui'

const engagementModels = [
    {
        title: 'Fixed-price projects',
        description: 'Clear scope, timeline, and budget agreed upfront — ideal for well-defined projects with a fixed deliverable.',
    },
    {
        title: 'Dedicated team',
        description: 'A committed team working exclusively on your product, scaling up or down as your roadmap evolves.',
    },
    {
        title: 'Time & material',
        description: 'Flexible, pay-as-you-go engagement for evolving requirements and ongoing iterative work.',
    },
]

const faqs = [
    {
        question: 'How long does a typical project take?',
        answer: 'Timelines vary by scope, but most web projects launch within 4-8 weeks, and larger platforms may take longer. We’ll give you a clear estimate after understanding your requirements.',
    },
    {
        question: 'Do you offer support after launch?',
        answer: 'Yes. Every project includes a warranty period, and we offer ongoing maintenance and support plans to keep your product running smoothly long after launch.',
    },
    {
        question: 'Can you work with our existing tech stack?',
        answer: 'Absolutely. While we specialize in React, Vue, Laravel, Spring, and cloud platforms like AWS and Firebase, we can adapt to your existing codebase and tools.',
    },
    {
        question: 'How do you handle project communication?',
        answer: 'You’ll have a single point of contact and regular progress updates, so you always know where your project stands.',
    },
    {
        question: 'What if my requirements change mid-project?',
        answer: 'We work iteratively, so scope adjustments are expected and handled transparently — we’ll discuss impact on timeline and cost before any change.',
    },
]

const ServicesList = () => (
    <section className={`${containerClass} py-20 sm:py-28`}>
        <StaggerGroup className="divide-y divide-ink/12 border-y border-ink/12">
            {services.map((service) => (
                <motion.div
                    key={service.title}
                    variants={staggerItem}
                    transition={itemTransition}
                    className="grid gap-3 py-8 lg:grid-cols-[5fr_5fr_2fr] lg:items-baseline lg:gap-10"
                >
                    <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{service.title}</h2>
                    <p className="max-w-lg text-lg text-dusk">{service.description}</p>
                    <Link
                        to="/contact"
                        aria-label={`Discuss ${service.title}`}
                        className={`${textLinkClass} justify-self-start lg:justify-self-end`}
                    >
                        Discuss this
                    </Link>
                </motion.div>
            ))}
        </StaggerGroup>
    </section>
)

const EngagementModels = () => (
    <section className="bg-night text-white">
        <div className={`${containerClass} py-20 sm:py-28`}>
            <SectionHeading title="Three ways to work with us" />

            <StaggerGroup className="mt-14 grid gap-x-8 gap-y-10 md:grid-cols-3">
                {engagementModels.map((model) => (
                    <motion.div
                        key={model.title}
                        variants={staggerItem}
                        transition={itemTransition}
                        className="border-t border-white/25 pt-5"
                    >
                        <h3 className="text-xl font-semibold tracking-[-0.01em]">{model.title}</h3>
                        <p className="mt-3 text-white/75">{model.description}</p>
                    </motion.div>
                ))}
            </StaggerGroup>
        </div>
    </section>
)

const Faq = () => (
    <section className={`${containerClass} grid gap-10 py-20 sm:py-28 lg:grid-cols-[5fr_7fr] lg:gap-20`}>
        <SectionHeading title="Questions we hear often" />

        <StaggerGroup className="divide-y divide-ink/12 border-y border-ink/12">
            {faqs.map((faq) => (
                <motion.details key={faq.question} variants={staggerItem} transition={itemTransition} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-iris [&::-webkit-details-marker]:hidden">
                        {faq.question}
                        <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            className="shrink-0 transition-transform duration-200 group-open:rotate-180"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                        </svg>
                    </summary>
                    <p className="max-w-2xl pb-7 text-dusk">{faq.answer}</p>
                </motion.details>
            ))}
        </StaggerGroup>
    </section>
)

// FAQPage structured data from the `faqs` list above — qualifies the section
// for a rich-result FAQ snippet in search results.
function buildFaqSchema() {
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
    }
}

// One Service entry per offering in `services` above, linked back to the
// sitewide Organization/LocalBusiness entity via its @id.
function buildServicesSchema() {
    return {
        '@context': 'https://schema.org',
        '@graph': services.map((service) => ({
            '@type': 'Service',
            name: service.title,
            description: service.description,
            provider: { '@id': `${SITE_URL}/#organization` },
            areaServed: ['Sri Lanka', 'Worldwide'],
        })),
    }
}

export function Services() {
    return (
        <>
            <Seo
                title="Software Development Services in Sri Lanka | JayarathnaTech Solutions"
                description="End-to-end software development services from a Sri Lanka-based company — web, e-commerce, mobile, UI/UX, SaaS, and ongoing support for clients in Sri Lanka and internationally."
            />
            <JsonLd
                id="breadcrumb"
                data={buildBreadcrumbSchema([
                    { name: 'Home', url: '/' },
                    { name: 'Services', url: '/services' },
                ])}
            />
            <JsonLd id="services" data={buildServicesSchema()} />
            <JsonLd id="faq" data={buildFaqSchema()} />

            <PageHero
                photo={sitePhotos.deskLaptop}
                title="Digital solutions built for growth"
                description="End-to-end software development that helps businesses launch, scale and succeed."
            >
                <Link to="/contact" className={`mt-9 ${primaryButtonClass}`}>
                    Get a quote
                </Link>
            </PageHero>
            <ServicesList />
            <EngagementModels />
            <Faq />
            <CtaBanner />
        </>
    )
}
