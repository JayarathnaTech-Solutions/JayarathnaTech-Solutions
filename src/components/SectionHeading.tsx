import { Link } from 'react-router'
import { Reveal } from './motion'
import type { ISectionHeadingProps } from '../types'

/** Section title with an optional lead and link. Takes its text color from the section it sits in. */
export const SectionHeading = ({ title, description, link }: ISectionHeadingProps) => (
    <Reveal className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div>
            <h2 className="max-w-2xl text-3xl leading-[1.05] font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
                {title}
            </h2>
            {description && <p className="mt-4 max-w-xl text-lg opacity-75">{description}</p>}
        </div>
        {link && (
            <Link
                to={link.to}
                className="font-medium underline decoration-current/30 underline-offset-4 transition-colors hover:decoration-current"
            >
                {link.label}
            </Link>
        )}
    </Reveal>
)
