import { motion } from 'motion/react'
import { StaggerGroup } from './motion'
import { SectionHeading } from './SectionHeading'
import { itemTransition, staggerItem } from '../lib/motion'
import { team } from '../lib/team'
import { containerClass } from '../lib/ui'

export const Team = () => (
    <section className="bg-white">
        <div className={`${containerClass} py-20 sm:py-28`}>
            <SectionHeading title="Meet the team" />

            <StaggerGroup className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {team.map((member) => (
                    <motion.div key={member.name} variants={staggerItem} transition={itemTransition}>
                        <img
                            src={member.img}
                            alt={member.name}
                            loading="lazy"
                            className="aspect-[4/5] w-full rounded-2xl bg-ink/10 object-cover"
                        />
                        <h3 className="mt-5 text-xl font-semibold tracking-[-0.01em]">{member.name}</h3>
                        <p className="mt-1 text-dusk">{member.role}</p>
                    </motion.div>
                ))}
            </StaggerGroup>
        </div>
    </section>
)
