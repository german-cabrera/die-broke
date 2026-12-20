import { useId, useState } from 'react'

import { Field } from '@/components/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { setLeftoverAccount, type Account } from '@/data'
import { errorMessage } from '@/lib/errors'

const AUTOMATIC = 'automatic'

interface LeftoverAccountSelectProps {
  /** Accounts leftover money can go to: cash and brokerage. */
  accounts: Account[]
  /** The account chosen on the profile, if any. */
  chosenId: string | undefined
  /** What the engine picks when nothing is chosen, to show next to "Automatic". */
  automaticName: string
}

/** Where take-home pay goes once savings and spending are covered. Saves on change. */
export function LeftoverAccountSelect({
  accounts,
  chosenId,
  automaticName,
}: LeftoverAccountSelectProps) {
  const id = useId()
  const [error, setError] = useState<string>()

  function choose(value: string) {
    setLeftoverAccount(value === AUTOMATIC ? null : value).then(
      () => setError(undefined),
      (cause: unknown) => setError(`Couldn't save: ${errorMessage(cause)}`),
    )
  }

  return (
    <Field
      id={id}
      label="Leftover money goes to"
      hint="Take-home pay left after savings and spending."
      error={error}
    >
      <Select value={chosenId ?? AUTOMATIC} onValueChange={choose}>
        <SelectTrigger id={id} className="w-full sm:w-80" aria-describedby={`${id}-hint`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTOMATIC}>Automatic: {automaticName}</SelectItem>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {account.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
