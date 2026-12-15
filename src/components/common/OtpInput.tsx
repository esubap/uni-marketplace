import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/utils/cn';

interface OtpInputProps {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  disabled?: boolean;
  error?: boolean;
}

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  error = false,
}: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  // When cleared after an error, focus the first OTP box automatically for quick retry
  useEffect(() => {
    if (error && value.length === 0) {
      refs.current[0]?.focus();
    }
  }, [error, value]);

  const setChar = (idx: number, char: string) => {
    const clean = char.replace(/\D/g, '').slice(-1);
    const nextArr = [...digits];
    nextArr[idx] = clean;
    onChange(nextArr.join(''));
    if (clean && idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    refs.current[Math.min(pasted.length - 1, length - 1)]?.focus();
  };

  return (
    <div className="flex justify-center gap-2">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          disabled={disabled}
          value={digit}
          aria-invalid={error}
          onChange={(e) => setChar(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          aria-label={`OTP digit ${idx + 1}`}
          className={cn(
            'h-12 w-11 rounded-xl border bg-white text-center text-lg font-extrabold text-slate-900 outline-none transition-all dark:bg-navy-800 dark:text-white',
            error
              ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/25 focus:border-rose-500 dark:border-rose-500 dark:bg-rose-500/15'
              : 'border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/25 dark:border-navy-700 dark:focus:border-teal-400',
            disabled && 'opacity-60'
          )}
        />
      ))}
    </div>
  );
}
