import { Check } from 'lucide-react'
import { Link } from 'react-router'
import Reveal from '@/components/Reveal'
import { Button } from '@/components/ui/button'
import { PLANS, type PlanId } from '@/lib/plan'
import { cn } from '@/lib/utils'

type Props = {
  chooseLink: (plan: PlanId) => string // where "Choose Plus / Pro" goes
  currentPlan?: PlanId | null
}

// Plus and Pro side by side (home page and /plans).
export default function PlanCards({ chooseLink, currentPlan }: Props) {
  return (
    <div className="grid md:grid-cols-2">
      {PLANS.map((plan, i) => (
        <Reveal
          as="article"
          key={plan.id}
          delay={i * 120}
          className={cn('flex flex-col p-6 md:p-10', plan.highlight ? 'brand-bar' : 'bg-card')}
        >
          <h3 className="font-heading text-6xl leading-none font-bold">{plan.name}</h3>
          <p className="mt-3 text-muted-foreground">{plan.description}</p>
          <p className="mt-8 font-heading text-2xl font-bold">{plan.price}</p>
          <ul className="mt-6 mb-10 flex flex-col gap-3">
            {plan.features.map((feature) => (
              <li key={feature} className="flex items-start gap-3">
                <Check className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                {feature}
              </li>
            ))}
          </ul>
          {plan.id === currentPlan ? (
            <p className="mt-auto flex h-12 items-center justify-center border font-heading text-lg font-bold">
              Your plan
            </p>
          ) : (
            <Button
              variant={plan.highlight ? 'secondary' : 'default'}
              className="mt-auto h-12 w-full text-lg"
              nativeButton={false}
              render={<Link to={chooseLink(plan.id)} />}
            >
              Choose {plan.name}
            </Button>
          )}
        </Reveal>
      ))}
    </div>
  )
}
