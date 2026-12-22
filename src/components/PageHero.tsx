import { Reveal } from './motion'
import { containerClass } from '../lib/ui'
import type { IPageHeroProps } from '../types'

/**
 * Night header that opens every public page. The navbar is white-on-glass until
 * the page scrolls, so whatever sits under it at the top has to be dark.
 */
export const PageHero = ({ title, description, photo, children }: IPageHeroProps) => (
    <section className="relative isolate overflow-hidden bg-night text-white">
        {photo && (
            <>
                <img
                    src={photo.src}
                    srcSet={photo.srcSet}
                    sizes="100vw"
                    alt=""
                    fetchPriority="high"
                    className="absolute inset-0 -z-10 h-full w-full object-cover"
                />
                <div className="absolute inset-0 -z-10 bg-linear-to-t from-night via-night/55 to-night/40" />
            </>
        )}
        <div
            className={`${containerClass} flex flex-col justify-end pt-[calc(var(--nav-bottom)+4rem)] pb-14 sm:pb-20 ${photo ? 'min-h-[68svh]' : ''}`}
        >
            <Reveal>
                <h1 className="max-w-4xl text-5xl leading-none font-bold tracking-[-0.04em] text-balance sm:text-7xl">
                    {title}
                </h1>
                {description && <p className="mt-6 max-w-xl text-lg text-white/80">{description}</p>}
                {children}
            </Reveal>
        </div>
    </section>
)
