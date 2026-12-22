import { Reveal } from './motion'
import { useCompanies } from '../lib/useCompanies'
import type { Company } from '../types'

const cardClass =
    'flex h-20 w-[calc(50%-0.5rem)] shrink-0 items-center justify-center rounded-2xl bg-white p-5 sm:w-44'

function CompanyLogo({ company }: { company: Company }) {
    const logo = <img src={company.logoUrl} alt={company.name} className="max-h-10 w-full object-contain" />

    if (company.websiteUrl) {
        return (
            <a href={company.websiteUrl} target="_blank" rel="noreferrer" className={cardClass}>
                {logo}
            </a>
        )
    }

    return <div className={cardClass}>{logo}</div>
}

export function CompanyLogos() {
    const companies = useCompanies()

    if (companies !== null && companies.length === 0) return null

    return (
        <section className="mx-auto max-w-7xl px-6 pt-20 sm:pt-28">
            <Reveal>
                <p className="text-center text-dusk">Businesses we have worked with</p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                    {companies === null
                        ? [0, 1, 2, 3, 4].map((i) => (
                              <div key={i} className="h-20 w-[calc(50%-0.5rem)] shrink-0 animate-pulse sm:w-44 rounded-2xl bg-ink/10" />
                          ))
                        : companies.map((company) => <CompanyLogo key={company.id} company={company} />)}
                </div>
            </Reveal>
        </section>
    )
}
