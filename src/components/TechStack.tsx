import { motion } from 'motion/react'
import { StaggerGroup } from './motion'
import { SectionHeading } from './SectionHeading'
import { itemTransition, staggerItem } from '../lib/motion'
import { technologyGroups } from '../lib/technologyGroups'
import { containerClass } from '../lib/ui'

export const TechStack = () => (
    <section className={`${containerClass} py-20 sm:py-28`}>
        <SectionHeading title="Technologies we use" />

        <StaggerGroup className="mt-12 grid gap-x-8 gap-y-10 md:grid-cols-3">
            {technologyGroups.map((group) => (
                <motion.div key={group.category} variants={staggerItem} transition={itemTransition}>
                    <h3 className="text-dusk">{group.category}</h3>
                    <ul className="mt-4 divide-y divide-ink/12 border-y border-ink/12">
                        {group.items.map((tech) => (
                            <li key={tech.name} className="py-4 text-xl font-semibold tracking-[-0.01em]">
                                {tech.name}
                            </li>
                        ))}
                    </ul>
                </motion.div>
            ))}
        </StaggerGroup>
    </section>
)
