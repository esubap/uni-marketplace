import { CheckCircle2, MapPin, MessageSquare, ShieldCheck, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AdminSocialLinks } from '@/components/common/AdminSocialLinks';
import { PageBackHeader } from '@/components/common/PageBackHeader';

export function HowItWorksPage() {
  const { t } = useTranslation();
  const steps = [
    {
      icon: UserCheck,
      title: t('info.step1Title'),
      desc: t('info.step1Desc'),
    },
    {
      icon: CheckCircle2,
      title: t('info.step2Title'),
      desc: t('info.step2Desc'),
    },
    {
      icon: MessageSquare,
      title: t('info.step3Title'),
      desc: t('info.step3Desc'),
    },
    {
      icon: MapPin,
      title: t('info.step4Title'),
      desc: t('info.step4Desc'),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.howItWorks')} backTo="/" />
      <div className="grid gap-4 sm:grid-cols-2">
        {steps.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="uni-card space-y-2 p-5">
              <Icon className="h-6 w-6 text-teal-600" />
              <h2 className="text-base font-extrabold">{s.title}</h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{s.desc}</p>
            </div>
          );
        })}
      </div>
      <div className="uni-card space-y-3 p-5">
        <h2 className="text-sm font-extrabold">{t('home.contactAdminTitle')}</h2>
        <AdminSocialLinks />
      </div>
    </div>
  );
}

export function SafetyTipsPage() {
  const { t } = useTranslation();
  const tips = [
    t('info.tip1'),
    t('info.tip2'),
    t('info.tip3'),
    t('info.tip4'),
    t('info.tip5'),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.safetyTips')} backTo="/" />
      <div className="uni-card space-y-3 p-6">
        {tips.map((tip) => (
          <div key={tip} className="uni-surface flex items-start gap-3 p-3.5 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span className="leading-relaxed text-slate-700 dark:text-slate-200">{tip}</span>
          </div>
        ))}
      </div>
      <div className="uni-card space-y-3 p-5">
        <h2 className="text-sm font-extrabold">{t('home.contactAdminTitle')}</h2>
        <AdminSocialLinks />
      </div>
    </div>
  );
}
