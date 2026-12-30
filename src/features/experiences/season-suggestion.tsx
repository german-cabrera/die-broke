import { useState } from 'react'

import { FormError } from '@/components/field'
import { Button } from '@/components/ui/button'
import { addSeasons, type SeasonInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { suggestSeasons } from './seasons'

interface SeasonSuggestionProps {
  /** Your current age and the last age you plan for; null until About you is filled in. */
  ages: { current: number; end: number } | null
  onAddOwn: () => void
}

/** Shown before there are seasons: suggests some, to look over before adding. */
export function SeasonSuggestion({ ages, onAddOwn }: SeasonSuggestionProps) {
  const [preview, setPreview] = useState<SeasonInput[] | null>(null)
  const [error, setError] = useState<string>()

  if (!ages) {
    return (
      <p className="text-sm text-muted-foreground">
        To split your life into seasons, add your birth date and the age to plan to: Edit plan, on
        the Plan tab.
      </p>
    )
  }

  async function add(seasons: SeasonInput[]) {
    try {
      await addSeasons(seasons)
    } catch (caught) {
      setError(`Couldn't add them: ${errorMessage(caught)}`)
    }
  }

  return (
    <div className="grid gap-3 rounded-lg border border-dashed p-4">
      <p className="text-sm">
        Seasons split your life into stretches, 5 years at a time until 50 and a decade after, so
        you can plan what fits each one while you still can.
      </p>
      {preview ? (
        <>
          <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {preview.map((season) => (
              <li key={season.startAge} className="flex justify-between gap-4">
                <span className="font-medium">{season.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {season.startAge} to {season.endAge}
                </span>
              </li>
            ))}
          </ul>
          <FormError message={error} />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => add(preview)}>Add these seasons</Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <p className="text-xs text-muted-foreground">You can change any of them later.</p>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPreview(suggestSeasons(ages.current, ages.end))}>
            Suggest my seasons
          </Button>
          <Button variant="outline" onClick={onAddOwn}>
            Add one myself
          </Button>
        </div>
      )}
    </div>
  )
}
