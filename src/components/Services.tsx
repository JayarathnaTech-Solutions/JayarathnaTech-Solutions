import { motion } from 'motion/react'
import { Reveal, StaggerGroup } from './motion'
import { SectionHeading } from './SectionHeading'
import { itemTransition, staggerItem } from '../lib/motion'
import { services } from '../lib/services'
import { sitePhotos } from '../lib/sitePhotos'
import { containerClass } from '../lib/ui'

export const Services = () => (
    <section className={`${containerClass} py-20 sm:py-28`}>
        <SectionHeading title="What we build" link={{ label: 'All services', to: '/services' }} />

        <div className="mt-12 grid gap-12 lg:grid-cols-[5fr_7fr] lg:gap-20">
            <Reveal className="hidden lg:block">
                <img
                    src={sitePhotos.codeLines.src}
                    srcSet={sitePhotos.codeLines.srcSet}
                    sizes="40vw"
                    alt=""
                    loading="lazy"
                    className="h-full w-full rounded-2xl object-cover"
                />
            </Reveal>

            <StaggerGroup className="divide-y divide-ink/12 border-y border-ink/12">
                {services.map((service) => (
                    <motion.div
                        key={service.title}
                        variants={staggerItem}
                        transition={itemTransition}
                        className="grid gap-2 py-6 sm:grid-cols-2 sm:gap-8"
                    >
                        <h3 className="text-xl font-semibold tracking-[-0.01em]">{service.title}</h3>
                        <p className="text-dusk">{service.description}</p>
                    </motion.div>
                ))}
            </StaggerGroup>
        </div>
    </section>
)
