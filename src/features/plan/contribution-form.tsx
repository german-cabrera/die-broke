import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { CheckboxField, Field, FormButtons, FormError, TextField } from '@/components/field'
import { SelectField } from '@/components/select-field'
import { Button } from '@/components/ui/button'
import {
  contributionKinds,
  saveContribution,
  type Account,
  type Contribution,
  type ContributionInput,
  type Income,
} from '@/data'
import { errorMessage } from '@/lib/errors'

import { contributionFormSchema, contributionFormValues, type PlanAges } from './form-schemas'
import { contributionKindLabels } from './labels'

interface ContributionFormProps {
  /** The savings to edit; leave out to add some. */
  contribution?: Contribution
  /** Accounts savings can go into: every account but the home. */
  accounts: Account[]
  incomes: Income[]
  ages: PlanAges | null
  onDone: () => void
}

const namesById = (items: { id: string; name: string }[]) =>
  Object.fromEntries(items.map((item) => [item.id, item.name]))

export function ContributionForm({
  contribution,
  accounts,
  incomes,
  ages,
  onDone,
}: ContributionFormProps) {
  const id = useId()
  const schema = useMemo(() => contributionFormSchema(ages?.end ?? null), [ages?.end])
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: contributionFormValues(contribution, { accounts, incomes, ages }),
  })
  const kind = useWatch({ control, name: 'kind' })
  const untilRetirement = useWatch({ control, name: 'untilRetirement' })
  const accountId = useWatch({ control, name: 'accountId' })
  const into = accounts.find((account) => account.id === accountId)

  async function onSubmit(values: ContributionInput) {
    try {
      await saveContribution(values, contribution?.id)
      onDone()
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  if (accounts.length === 0) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          Add an account first, such as a 401(k), then say what you put into it here.
        </p>
        <Button variant="ghost" className="justify-self-start" onClick={onDone}>
          Close
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={control}
          name="accountId"
          id={`${id}-accountId`}
          label="Into"
          hint={
            into?.type === '401k'
              ? 'Comes out of your pay before tax.'
              : 'Comes out of your take-home pay.'
          }
          error={errors.accountId?.message}
          options={accounts.map((account) => account.id)}
          labels={namesById(accounts)}
        />
        <SelectField
          control={control}
          name="kind"
          id={`${id}-kind`}
          label="How much"
          options={contributionKinds}
          labels={contributionKindLabels}
        />
        {kind === 'percentOfIncome' ? (
          <>
            {incomes.length > 0 ? (
              <SelectField
                control={control}
                name="incomeId"
                id={`${id}-incomeId`}
                label="Of"
                hint="Stops when this income ends."
                error={errors.incomeId?.message}
                options={incomes.map((income) => income.id)}
                labels={namesById(incomes)}
              />
            ) : (
              <Field id={`${id}-incomeId`} label="Of" error={errors.incomeId?.message}>
                <p className="text-sm text-muted-foreground">Add an income first.</p>
              </Field>
            )}
            <div className="grid grid-cols-2 gap-4">
              <TextField
                id={`${id}-percent`}
                label="Your share (%)"
                inputMode="decimal"
                placeholder="10"
                error={errors.percent?.message}
                {...register('percent')}
              />
              <TextField
                id={`${id}-employerPercent`}
                label="Employer adds (%)"
                inputMode="decimal"
                placeholder="4"
                hint="Optional."
                error={errors.employerPercent?.message}
                {...register('employerPercent')}
              />
            </div>
          </>
        ) : (
          <>
            <TextField
              id={`${id}-monthly`}
              label="Per month ($)"
              inputMode="decimal"
              placeholder="500"
              error={errors.monthly?.message}
              {...register('monthly')}
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                id={`${id}-startAge`}
                label="Start age"
                inputMode="numeric"
                error={errors.startAge?.message}
                {...register('startAge')}
              />
              {untilRetirement ? (
                <Field id={`${id}-endAge`} label="End age">
                  <p className="py-1.5 text-sm text-muted-foreground">
                    {ages ? `When you retire, at ${ages.retirement}` : 'When you retire'}
                  </p>
                </Field>
              ) : (
                <TextField
                  id={`${id}-endAge`}
                  label="End age"
                  inputMode="numeric"
                  error={errors.endAge?.message}
                  {...register('endAge')}
                />
              )}
            </div>
            <div className="sm:col-span-2">
              <CheckboxField
                id={`${id}-untilRetirement`}
                label="Stops when I retire"
                {...register('untilRetirement')}
              />
            </div>
          </>
        )}
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
