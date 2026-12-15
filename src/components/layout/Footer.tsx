import { Mail, Phone, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminSocialLinks } from '@/components/common/AdminSocialLinks';

export function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="border-t border-slate-200 bg-navy-950 text-slate-300 dark:border-navy-800">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-12">
          {/* Brand */}
          <div className="space-y-4 md:col-span-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-blue-600 text-white">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-wide text-white">
                  UNI MARKETPLACE
                </h2>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-400">
                  All Universities Student Exchange
                </p>
              </div>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-slate-400">
              {t('app.subtitle')}
            </p>
            <div className="space-y-2 pt-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-white">
                {t('home.contactAdminTitle')}
              </p>
              <AdminSocialLinks compact />
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3 md:col-span-3">
            <h3 className="text-sm font-extrabold text-white">{t('nav.home')}</h3>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <Link to="/products" className="hover:text-teal-400">
                  {t('nav.browse')}
                </Link>
              </li>
              <li>
                <Link to="/sell" className="hover:text-teal-400">
                  {t('nav.sell')}
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-teal-400">
                  {t('nav.howItWorks')}
                </Link>
              </li>
              <li>
                <Link to="/safety-tips" className="hover:text-teal-400">
                  {t('nav.safetyTips')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Campus Safety & Direct Admin Contact */}
          <div className="space-y-3 md:col-span-4">
            <h3 className="text-sm font-extrabold text-white">Campus Safety & Admin</h3>
            <div className="rounded-xl border border-navy-700 bg-navy-900/70 p-3.5 text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <p className="leading-relaxed">
                  Verified university student community. Always meet in public campus areas and never send advance transfers before inspecting items.
                </p>
              </div>
            </div>
            <div className="space-y-1.5 text-xs text-slate-400">
              <a
                href="mailto:sesuba21@gmail.com"
                className="flex items-center gap-2 hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 text-rose-400" />
                <span>sesuba21@gmail.com</span>
              </a>
              <a href="tel:+251903974728" className="flex items-center gap-2 hover:text-white">
                <Phone className="h-3.5 w-3.5 text-emerald-400" />
                <span>+251903974728</span>
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-navy-800 pt-6 text-center text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} Uni Marketplace — All Universities Student Marketplace. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
