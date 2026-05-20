"use client";

import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface FilterDropdownOption {
  value: string;
  label: string;
}

interface FilterDropdownProps {
  label: string;
  value: string | null;
  options: ReadonlyArray<FilterDropdownOption>;
  onChange: (value: string | null) => void;
  displayValue?: (value: string) => string;
}

export function FilterDropdown({
  label,
  value,
  options,
  onChange,
  displayValue,
}: FilterDropdownProps) {
  const display = value
    ? displayValue
      ? displayValue(value)
      : (options.find((o) => o.value === value)?.label ?? value)
    : label;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-kelele-pink-glow text-kelele-pink text-sm font-semibold hover:bg-kelele-pink/10 transition-colors"
        aria-label={value ? `${label}: ${display}` : label}
      >
        <span>{display}</span>
        <ChevronDown size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {options.length === 0 ? (
          <DropdownMenuItem disabled>No options</DropdownMenuItem>
        ) : (
          <>
            {value && (
              <DropdownMenuItem onClick={() => onChange(null)}>
                Clear {label.toLowerCase()}
              </DropdownMenuItem>
            )}
            {options.map((o) => (
              <DropdownMenuItem
                key={o.value}
                onClick={() => onChange(o.value)}
                className={
                  o.value === value
                    ? "bg-kelele-pink-glow text-kelele-pink font-semibold"
                    : ""
                }
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
