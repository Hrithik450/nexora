import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type OptionHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Check, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { cn } from '../utils/cn.js';

const baseControl =
  'w-full rounded-[6px] border border-[#2d2f31]/40 bg-white px-3.5 py-2.5 text-sm text-[#2d2f31] placeholder:text-[#6a6f73] focus:border-[#6d28d2] focus:outline-none focus:ring-1 focus:ring-[#6d28d2]';

export function Input({ className, type, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [showPassword, setShowPassword] = useState(false);

  if (type === 'password') {
    return (
      <div className="relative">
        <input
          type={showPassword ? 'text' : 'password'}
          className={cn(baseControl, 'pr-10', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[4px] p-1 text-[#6a6f73] transition hover:text-[#1c1d1f] cursor-pointer"
        >
          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    );
  }

  return <input type={type} className={cn(baseControl, className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(baseControl, 'min-h-24', className)} {...props} />;
}

interface ParsedOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  id,
  name,
  'aria-label': ariaLabel,
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const [open, setOpen] = useState(false);
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue !== undefined ? String(defaultValue) : '',
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  const options = useMemo<ParsedOption[]>(() => {
    const parsed: ParsedOption[] = [];
    Children.forEach(children, (child) => {
      if (isValidElement<OptionHTMLAttributes<HTMLOptionElement>>(child) && child.type === 'option') {
        const optValue =
          child.props.value !== undefined
            ? String(child.props.value)
            : typeof child.props.children === 'string'
              ? child.props.children
              : '';
        parsed.push({
          value: optValue,
          label: child.props.children ?? optValue,
          disabled: child.props.disabled,
        });
      }
    });
    return parsed;
  }, [children]);

  const currentValue = value !== undefined ? String(value) : internalValue;
  const selectedOption =
    options.find((opt) => opt.value === currentValue) ?? options[0] ?? null;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (nextValue: string) => {
    setInternalValue(nextValue);
    setOpen(false);
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextValue, name: name ?? '' },
        currentTarget: { value: nextValue, name: name ?? '' },
      } as ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          baseControl,
          'flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
          open && 'border-[#6d28d2] ring-1 ring-[#6d28d2]',
          className,
        )}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : 'Select...'}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-[#667085] transition-transform',
            open && 'rotate-180 text-[#6d28d2]',
          )}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-[8px] border border-[#e4e7ec] bg-white p-1 shadow-lg"
        >
          {options.map((opt) => {
            const active = opt.value === currentValue;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                disabled={opt.disabled}
                onClick={() => handleSelect(opt.value)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-left text-sm transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                  active
                    ? 'bg-[#f5efff] font-semibold text-[#5022c3]'
                    : 'text-[#1c1d1f] hover:bg-[#f7f9fa]',
                )}
              >
                <span className="truncate">{opt.label}</span>
                {active ? <Check className="h-4 w-4 shrink-0 text-[#6d28d2]" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
