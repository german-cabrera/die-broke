import { zodResolver } from '@hookform/resolvers/zod'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { FormButtons, FormError, TextField } from '@/components/field'
import { SelectField } from '@/components/select-field'
import { accountTypes, saveAccount, type Account, type AccountInput } from '@/data'
import { errorMessage } from '@/lib/errors'

import { accountFormSchema, accountFormValues, returnForType } from './form-schemas'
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
    getValues,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(accountFormSchema),
    defaultValues: accountFormValues(account),
  })
  const type = useWatch({ control, name: 'type' })

  // A new account's return follows its type, until you type your own.
  function onTypeChange(next: Account['type']) {
    if (!account) setValue('expectedReturn', returnForType(getValues('expectedReturn'), type, next))
  }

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
          onValueChange={onTypeChange}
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
          hint="Before inflation, the way returns are quoted. Stock index funds have averaged about 10%; checking pays close to 0%."
          error={errors.expectedReturn?.message}
          {...register('expectedReturn')}
        />
      </div>
      <FormError message={errors.root?.message} />
      <FormButtons submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
