import { CheckCircle2, MapPin, MessageSquare, ShieldCheck, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AdminSocialLinks } from '@/components/common/AdminSocialLinks';
import { PageBackHeader } from '@/components/common/PageBackHeader';

export function HowItWorksPage() {
  const { t } = useTranslation();
  const steps = [
    {
      icon: UserCheck,
      title: '1. Register with Gmail OTP',
      desc: 'Create your student account, choose your unique username, and confirm with a 6-digit Gmail OTP code.',
    },
    {
      icon: CheckCircle2,
      title: '2. Post or Browse Listings',
      desc: 'Upload photos of textbooks, electronics, or dorm tools in seconds, or filter across all universities.',
    },
    {
      icon: MessageSquare,
      title: '3. Chat & Send Purchase Offer',
      desc: 'Message the seller in real time and send a purchase request with your suggested campus meeting spot.',
    },
    {
      icon: MapPin,
      title: '4. Meet Safely on Campus',
      desc: 'Inspect the item in public campus places like the library or student lounge before paying.',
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
    'Always meet in daylight at well-lit public campus places (Library, Student Lounge, Main Gate, Cafeteria).',
    'Inspect physical items and test phones, laptops, or calculators carefully before paying.',
    'Never send advance mobile money before seeing the product in person.',
    'Keep chats and purchase requests inside Uni Marketplace so there is a clear record.',
    'Use the Report button or contact Admin directly if you spot anything suspicious.',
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
