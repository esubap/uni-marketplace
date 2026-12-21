import { ArrowLeft, Home } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

interface PageBackHeaderProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  onBack?: () => void;
}

export function PageBackHeader({ title, subtitle, backTo, onBack }: PageBackHeaderProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (backTo) {
      navigate(backTo);
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 dark:border-navy-700 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition-colors hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            <span>{t('nav.back')}</span>
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-850 dark:text-slate-300 dark:hover:bg-navy-800"
          >
            <Home className="h-3.5 w-3.5" />
            <span>{t('nav.home')}</span>
          </Link>
        </div>
        <h1 className="pt-1 text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-slate-600 dark:text-slate-300 sm:text-sm">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
