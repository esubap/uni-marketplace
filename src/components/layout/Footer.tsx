import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminSocialLinks } from '@/components/common/AdminSocialLinks';

export function Footer() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <footer className="border-t border-slate-200 bg-navy-950 text-slate-300 dark:border-navy-800">
      <div className="mx-auto max-w-7xl space-y-6 px-4 pt-8 pb-24 sm:px-6 md:py-8 lg:px-8">
        {/* Contact Admin: only shown on Home page */}
        {isHome && (
          <div className="rounded-2xl border border-navy-800 bg-navy-900/70 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-white">{t('home.contactAdminTitle')}</h3>
                <p className="mt-0.5 text-xs text-slate-400">{t('home.contactAdminSub')}</p>
              </div>
              <AdminSocialLinks />
            </div>
          </div>
        )}

        <div className={isHome ? 'border-t border-navy-800 pt-5 text-center text-xs text-slate-500' : 'text-center text-xs text-slate-500'}>
          <p>&copy; {new Date().getFullYear()} {t('footer.rights')}</p>
        </div>
      </div>
    </footer>
  );
}
