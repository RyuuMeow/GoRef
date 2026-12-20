export function Toggle({
  name,
  on,
  disabled,
  change,
}: {
  name: string
  on: boolean
  disabled?: boolean
  change: (s: boolean) => void
}) {
  return (
    <div className="pref">
      <span>{name}</span>
      <button
        aria-label={name}
        disabled={disabled}
        type="button"
        className="switch"
        role="switch"
        aria-checked={on}
        onClick={() => change(!on)}
      >
        <span />
      </button>
    </div>
  )
}
