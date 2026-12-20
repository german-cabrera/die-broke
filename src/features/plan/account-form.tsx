import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { SelectField } from '@/components/select-field'
import { accountTypes, saveAccount, type Account, type AccountInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { accountFormSchema, accountFormValues } from './form-schemas'
import { accountTypeHints, accountTypeLabels } from './labels'

interface AccountFormProps {
  /** The account to edit; leave out to add one. */
  account?: Account
  onDone: () => void
}

export function AccountForm({ account, onDone }: AccountFormProps) {
  const id = useId()
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(accountFormSchema),
    defaultValues: accountFormValues(account),
  })
  const type = useWatch({ control, name: 'type' })

  async function onSubmit(values: AccountInput) {
    try {
      await saveAccount(values, account?.id)
      onDone()
    } catch (error) {
      setError('root', { message: `Couldn't save: ${errorMessage(error)}` })
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id={`${id}-name`}
          label="Name"
          placeholder="Brokerage"
          error={errors.name?.message}
          {...register('name')}
        />
        <SelectField
          control={control}
          name="type"
          id={`${id}-type`}
          label="Type"
          hint={accountTypeHints[type]}
          options={accountTypes}
          labels={accountTypeLabels}
        />
        <TextField
          id={`${id}-balance`}
          label="Balance ($)"
          inputMode="decimal"
          placeholder="25,000"
          error={errors.balance?.message}
          {...register('balance')}
        />
        <TextField
          id={`${id}-expectedReturn`}
          label="Expected return (% a year)"
          inputMode="decimal"
          placeholder="5"
          hint="After inflation: for example 5% for mostly stocks, 0% for cash."
          error={errors.expectedReturn?.message}
          {...register('expectedReturn')}
        />
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
