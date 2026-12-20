import type { ComponentProps, ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface FieldProps {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
}

/**
 * A label, a control, and either a hint or an error below it. The control
 * should use `id`, and describedBy(id, error) for aria-describedby.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

type TextFieldProps = ComponentProps<typeof Input> & {
  id: string
  label: string
  hint?: string
  error?: string
}

/** A text input in a Field. Spread react-hook-form's register() into it. */
export function TextField({ id, label, hint, error, ...inputProps }: TextFieldProps) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...inputProps}
      />
    </Field>
  )
}

type CheckboxFieldProps = Omit<ComponentProps<'input'>, 'type'> & {
  id: string
  label: string
}

/** A checkbox with its label beside it. Spread react-hook-form's register() into it. */
export function CheckboxField({ id, label, ...inputProps }: CheckboxFieldProps) {
  return (
    <div className="flex items-center gap-2">
      <input id={id} type="checkbox" className="size-4 accent-primary" {...inputProps} />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

/** A form-wide error, such as a failed save. */
export function FormError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}

interface FormButtonsProps {
  submitting: boolean
  submitLabel?: string
  /** Shows a Cancel button when given. */
  onCancel?: () => void
}

export function FormButtons({ submitting, submitLabel = 'Save', onCancel }: FormButtonsProps) {
  return (
    <div className="flex gap-2">
      <Button type="submit" disabled={submitting}>
        {submitLabel}
      </Button>
      {onCancel && (
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}
