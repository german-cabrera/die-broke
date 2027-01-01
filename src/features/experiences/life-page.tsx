import { CompassIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useExperiences, usePlan, useSeasons } from '@/data'
import type { Plan } from '@/engine'
import { usePlanView } from '@/features/plan/use-plan-view'

import { ExperienceImpact } from './experience-impact'
import { ExperienceList, type Editing } from './experience-list'
import { lifeImpact } from './impact'
import { LifeChart } from './life-chart'
import { LifeNumbers } from './life-numbers'

const samePlan = (a: Plan, b: Plan) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Your life on one page: your plan's numbers at the top, your money from
 * now to the end of your plan with the seasons of your life and your
 * experiences below it, what a picked experience costs you, and the list
 * where seasons and experiences are planned. Each change shows how far it
 * moved the numbers.
 */
export function LifePage() {
  const plan = usePlan()
  const seasons = useSeasons()
  const experiences = useExperiences()
  // Read once, like the plan's ages, so the years don't change mid-session.
  const [thisYear] = useState(() => new Date().getFullYear())
  const [editing, setEditing] = useState<Editing>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The plan before your last change, to show what it moved.
  const [lastPlan, setLastPlan] = useState(plan)
  const [baseline, setBaseline] = useState<Plan | null>(null)
  if (plan !== lastPlan) {
    setLastPlan(plan)
    if (lastPlan && plan && !samePlan(lastPlan, plan)) setBaseline(lastPlan)
  }

  const now = usePlanView(plan, thisYear)
  const before = usePlanView(baseline, thisYear)
  const impact = useMemo(
    () => (plan && selectedId ? lifeImpact(plan, selectedId) : null),
    [plan, selectedId],
  )

  if (plan === undefined || seasons === undefined || experiences === undefined) return null
  const selected = experiences.find((e) => e.id === selectedId) ?? null

  const scrollTo = (id: string, block: ScrollLogicalPosition) =>
    // After the render that opens what's scrolled to.
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block }),
    )
  const show = (id: string) => {
    setSelectedId(id)
    scrollTo('life-timeline', 'start')
  }
  const edit = (id: string) => {
    setEditing({ kind: 'experience', id })
    scrollTo(`experience-${id}`, 'center')
  }

  return (
    // minmax(0, 1fr), so the chart narrows with the screen instead of widening the page.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {now && (
        <LifeNumbers
          kpis={now.kpis}
          before={before?.kpis ?? null}
          details={now.details}
          onHideChanges={() => setBaseline(null)}
        />
      )}
      {now ? (
        <section
          id="life-timeline"
          aria-label="Your life"
          className="grid scroll-mt-28 gap-4 surface p-5 sm:p-6"
        >
          <LifeChart
            plan={now.plan}
            projection={now.shown}
            experiences={experiences}
            seasons={seasons}
            selectedId={selected?.id ?? null}
            onSelect={setSelectedId}
            without={impact?.withoutCents ?? null}
            onShowGroup={(key) => scrollTo(`group-${key}`, 'start')}
            thisYear={thisYear}
          />
          <ExperienceImpact
            experience={selected}
            seasons={seasons}
            plan={now.plan}
            impact={impact}
            thisYear={thisYear}
            onEdit={edit}
            onClose={() => setSelectedId(null)}
          />
        </section>
      ) : (
        <p className="flex items-center gap-3 surface p-5 text-sm text-muted-foreground sm:p-6">
          <CompassIcon className="size-5 shrink-0 text-experience" aria-hidden />
          To see your whole life on one timeline, add your birth date and the age to plan to: Edit
          plan, on the Plan tab.
        </p>
      )}
      <ExperienceList
        plan={plan}
        seasons={seasons}
        experiences={experiences}
        editing={editing}
        setEditing={setEditing}
        selectedId={selected?.id ?? null}
        onShow={show}
      />
    </div>
  )
}
