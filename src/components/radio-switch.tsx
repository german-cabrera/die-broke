import { useId } from 'react'

interface RadioSwitchProps<T extends string> {
  /** Read by screen readers; not shown. */
  legend: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/** Radio buttons styled as one segmented control, so arrow keys move between them. */
export function RadioSwitch<T extends string>({
  legend,
  options,
  value,
  onChange,
}: RadioSwitchProps<T>) {
  const name = useId()
  return (
    <fieldset className="inline-flex w-fit flex-wrap rounded-lg bg-muted p-[3px] text-sm">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="cursor-pointer rounded-md border border-transparent px-2.5 py-0.5 font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-checked:border-input has-checked:bg-input/30 has-checked:text-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}
