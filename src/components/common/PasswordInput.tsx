import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/cn';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  showLeftIcon?: boolean;
  error?: boolean;
}

export function PasswordInput({
  className,
  showLeftIcon = true,
  error = false,
  ...props
}: PasswordInputProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      {showLeftIcon && (
        <Lock
          className={cn(
            'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2',
            error ? 'text-rose-500' : 'text-slate-400'
          )}
        />
      )}
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        aria-invalid={error}
        className={cn(
          'uni-input pr-11',
          showLeftIcon && 'pl-10',
          error &&
            'border-rose-500 bg-rose-50/60 ring-2 ring-rose-500/25 focus:border-rose-500 focus:ring-rose-500/25 dark:border-rose-500 dark:bg-rose-500/10',
          className
        )}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
        title={visible ? t('auth.hidePassword') : t('auth.showPassword')}
        className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-navy-700 dark:hover:text-white"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
