"use client";

import { EXPERIENCE_BANDS, experienceBand } from "@/types/creator";

export function FormCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-kelele-gray-border p-6 md:p-8">
      <h2 className="font-heading font-bold text-xl text-kelele-dark">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-1.5 text-sm text-kelele-gray-mid leading-relaxed">
          {subtitle}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-4">{children}</div>
    </div>
  );
}

export function FieldLabel({
  children,
  required,
  htmlFor,
}: {
  children: React.ReactNode;
  required?: boolean;
  htmlFor?: string;
}) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] font-semibold text-kelele-gray-mid">
      {children}
      {required && <span className="text-kelele-pink"> *</span>}
    </label>
  );
}

// The message under a required field the person tried to skip. Its id lets
// the field point at it with aria-describedby.
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-[12px] font-medium text-kelele-pink">
      {message}
    </p>
  );
}

export const inputClass = (error?: string) =>
  "px-4 py-3 rounded-[10px] bg-kelele-gray-light border text-sm placeholder:text-kelele-gray-mid focus:outline-none focus:border-kelele-pink focus:border-[1.5px] " +
  (error ? "border-kelele-pink border-[1.5px]" : "border-kelele-gray-border");

export function TextField({
  id,
  error,
  label,
  required,
  value,
  onChange,
  placeholder,
  type = "text",
  multiline,
  rows = 4,
  maxLength,
}: {
  id?: string;
  error?: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
}) {
  const errorId = id ? `${id}-error` : undefined;
  const shared = {
    id,
    value,
    placeholder,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? errorId : undefined,
  };
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel required={required} htmlFor={id}>
        {label}
      </FieldLabel>
      {multiline ? (
        <textarea
          {...shared}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          maxLength={maxLength}
          className={inputClass(error) + " resize-vertical"}
        />
      ) : (
        <input
          {...shared}
          type={type}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass(error)}
        />
      )}
      {(errorId || maxLength) && (
        <div className="flex items-start gap-3">
          <div className="flex-1">
            {errorId && <FieldError id={errorId} message={error} />}
          </div>
          {maxLength && (
            <span className="text-[12px] text-kelele-gray-mid tabular-nums">
              {value.length}/{maxLength} characters
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// A dropdown with a blank first choice, so nothing is picked until the
// person picks it. A saved value that is not among the options (a profile
// saved before the list existed) still shows, marked as needing a new pick.
export function SelectField({
  id,
  error,
  label,
  required,
  value,
  onChange,
  placeholder,
  options,
}: {
  id: string;
  error?: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  options: readonly string[];
}) {
  const errorId = `${id}-error`;
  const unlisted = value !== "" && !options.includes(value);
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel required={required} htmlFor={id}>
        {label}
      </FieldLabel>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={inputClass(error) + (value === "" ? " text-kelele-gray-mid" : " text-kelele-dark")}
      >
        <option value="">{placeholder}</option>
        {unlisted && <option value={value}>{value} (not in the list)</option>}
        {options.map((o) => (
          <option key={o} value={o} className="text-kelele-dark">
            {o}
          </option>
        ))}
      </select>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export function ChipToggle({
  active,
  onClick,
  children,
  tone = "dark",
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "dark" | "pink";
}) {
  const activeBg =
    tone === "pink" ? "bg-kelele-pink border-kelele-pink" : "bg-kelele-dark border-kelele-dark";
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors " +
        (active
          ? `${activeBg} text-white`
          : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
      }
    >
      {children}
    </button>
  );
}

export function SpecChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors " +
        (active
          ? "bg-kelele-pink-glow border-kelele-pink text-kelele-pink"
          : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
      }
    >
      {children}
    </button>
  );
}

// The four years-of-experience choices. value 0 means none picked yet. A
// number saved before the choices existed lights up the band it falls in.
export function ExperiencePicker({
  value,
  onChange,
  labelledBy,
}: {
  value: number;
  onChange: (years: number) => void;
  labelledBy: string;
}) {
  const current = value > 0 ? experienceBand(value) : null;
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
      {EXPERIENCE_BANDS.map((b) => (
        <button
          key={b.label}
          type="button"
          role="radio"
          aria-checked={current === b}
          onClick={() => onChange(b.years)}
          className={
            "min-w-[4rem] px-3.5 py-2 rounded-full border text-[13px] font-semibold transition-colors " +
            (current === b
              ? "bg-kelele-dark border-kelele-dark text-white"
              : "bg-white border-kelele-gray-border text-kelele-dark hover:bg-kelele-gray-light")
          }
        >
          {b.label} yrs
        </button>
      ))}
    </div>
  );
}

export function OptionCard({
  active,
  onClick,
  title,
  description,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "text-center p-3.5 rounded-xl transition-colors " +
        (active
          ? "bg-kelele-pink-glow border-[1.5px] border-kelele-pink"
          : "bg-white border border-kelele-gray-border hover:border-kelele-gray-mid")
      }
    >
      <div
        className={
          "text-sm font-semibold " +
          (active ? "text-kelele-pink" : "text-kelele-dark")
        }
      >
        {title}
      </div>
      <div className="text-[13px] text-kelele-gray-mid">{description}</div>
    </button>
  );
}
