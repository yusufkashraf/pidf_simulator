import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { clampNumber, fmtGain } from "../sim/format";

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={`switch${checked ? " is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" />
    </button>
  );
}

export function NumberField({
  value,
  min,
  max,
  decimals = 2,
  onChange,
  ariaLabel,
  disabled = false,
  width = 64,
  format,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  width?: number;
  format?: (value: number) => string;
}) {
  const formatValue = (v: number) =>
    format ? format(v) : Number.isFinite(v) ? v.toFixed(decimals) : "—";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => formatValue(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(formatValue(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals, editing]);

  const commit = () => {
    const parsed = Number.parseFloat(draft.replace(",", "."));
    if (Number.isFinite(parsed)) {
      const clamped = clampNumber(parsed, min, max);
      onChange(clamped);
      setDraft(formatValue(clamped));
    } else {
      setDraft(formatValue(value));
    }
    setEditing(false);
  };

  return (
    <input
      ref={inputRef}
      className="num-input"
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={draft}
      disabled={disabled}
      style={{ width }}
      onFocus={(event) => {
        setEditing(true);
        event.currentTarget.select();
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          commit();
          inputRef.current?.blur();
        } else if (event.key === "Escape") {
          setDraft(formatValue(value));
          setEditing(false);
          inputRef.current?.blur();
        }
      }}
    />
  );
}

export function Range({
  value,
  min,
  max,
  step,
  onChange,
  ariaLabel,
  disabled = false,
  tone = "accent",
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  disabled?: boolean;
  tone?: "accent" | "warm";
}) {
  const span = max - min || 1;
  const pct = clampNumber(((value - min) / span) * 100, 0, 100);
  return (
    <input
      className={`range range-${tone}${disabled ? " is-disabled" : ""}`}
      type="range"
      min={min}
      max={max}
      step={step}
      value={clampNumber(value, min, max)}
      disabled={disabled}
      aria-label={ariaLabel}
      style={{ "--fill": `${pct}%` } as CSSProperties}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

export function ParamSlider({
  label,
  unit,
  value,
  min,
  max,
  step,
  decimals,
  onChange,
  hint,
  live = false,
  disabled = false,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals: number;
  onChange: (value: number) => void;
  hint?: string;
  live?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={`param${disabled ? " is-disabled" : ""}`}>
      <div className="param-line">
        <span className="param-label" title={hint}>
          {label}
          {live && <span className="live-tag">live</span>}
        </span>
        <span className="param-number">
          <NumberField
            value={value}
            min={min}
            max={max}
            step={step}
            decimals={decimals}
            onChange={onChange}
            ariaLabel={label}
            disabled={disabled}
          />
          <span className="param-unit">{unit}</span>
        </span>
      </div>
      <Range
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
        ariaLabel={`${label} slider`}
        disabled={disabled}
      />
    </div>
  );
}

export function GainSlider({
  letter,
  name,
  unit,
  value,
  min,
  max,
  step,
  enabled,
  onChange,
  onToggle,
  hint,
}: {
  letter: string;
  name: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  enabled: boolean;
  onChange: (value: number) => void;
  onToggle: () => void;
  hint: string;
}) {
  return (
    <div className={`gain${enabled ? "" : " is-off"}`}>
      <div className="gain-line">
        <span className="gain-badge" aria-hidden="true">
          {letter}
        </span>
        <span className="gain-name" title={hint}>
          {name}
        </span>
        <span className="gain-unit">{unit}</span>
        <NumberField
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={onChange}
          ariaLabel={`${name} gain`}
          width={72}
          format={fmtGain}
        />
        <Toggle checked={enabled} onChange={onToggle} label={`Enable ${name}`} />
      </div>
      <Range
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
        ariaLabel={`${name} slider`}
        disabled={!enabled}
      />
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  small = false,
}: {
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (value: T) => void;
  ariaLabel: string;
  small?: boolean;
}) {
  return (
    <div className={`segmented${small ? " is-small" : ""}`} role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          className={`seg-btn${option.value === value ? " is-active" : ""}`}
          aria-pressed={option.value === value}
          title={option.title}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  unit,
  children,
  hint,
}: {
  label: string;
  unit?: string;
  children: ReactNode;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="field" title={hint}>
      <span className="field-label" id={id}>
        {label}
      </span>
      <span className="field-control">
        {children}
        {unit && <span className="field-unit">{unit}</span>}
      </span>
    </div>
  );
}

export function Section({
  title,
  eyebrow,
  action,
  children,
  tight = false,
}: {
  title: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  tight?: boolean;
}) {
  return (
    <section className={`section${tight ? " is-tight" : ""}`}>
      <header className="section-head">
        <div>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Disclosure({
  title,
  summary,
  children,
  defaultOpen = false,
}: {
  title: string;
  summary?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`disclosure${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="disclosure-head"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`chevron${open ? " is-open" : ""}`} aria-hidden="true" />
        <span className="disclosure-title">{title}</span>
        {summary && <span className="disclosure-summary">{summary}</span>}
      </button>
      {open && <div className="disclosure-body">{children}</div>}
    </section>
  );
}

export function Button({
  children,
  onClick,
  variant = "default",
  disabled = false,
  title,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "ghost" | "warm";
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}
