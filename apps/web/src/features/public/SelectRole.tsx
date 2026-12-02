import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Factory, ShieldCheck, Tractor } from 'lucide-react';
import { SpeakButton } from '@/voice/components';
import s from './public.module.scss';

export default function SelectRole() {
  const { t } = useTranslation();
  const roles = [
    ['/seller/dashboard', Tractor, 'seller'],
    ['/consumer/dashboard', Factory, 'consumer'],
    ['/broker/dashboard', ShieldCheck, 'broker'],
  ] as const;
  return (
    <div className={s.authCard} style={{ maxWidth: 980 }}>
      <h1>
        {t('role.title')} <SpeakButton k="role.title" size="sm" />
      </h1>
      <p>{t('role.sub')}</p>
      <div className={s.roleGrid}>
        {roles.map(([to, Icon, k]) => (
          <Link key={k} to={to} className={s.roleCard}>
            <Icon aria-hidden />
            <h3>{t(`role.${k}.title`)}</h3>
            <p>{t(`role.${k}.text`)}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
