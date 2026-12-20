import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'

import { Field } from '@/components/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** T is what the form holds, Out what it submits (after the resolver's transforms). */
interface SelectFieldProps<T extends FieldValues, Out extends FieldValues, V extends string> {
  control: Control<T, unknown, Out>
  name: FieldPath<T>
  id: string
  label: string
  hint?: string
  error?: string
  options: readonly V[]
  labels: Record<V, string>
}

/** A dropdown in a Field, wired to react-hook-form. */
export function SelectField<T extends FieldValues, Out extends FieldValues, V extends string>({
  control,
  name,
  id,
  label,
  hint,
  error,
  options,
  labels,
}: SelectFieldProps<T, Out, V>) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger
              id={id}
              className="w-full"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option} value={option}>
                  {labels[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </Field>
  )
}
