import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui';
import { computeCoverage } from '@/i18n/coverage';
import s from './public.module.scss';

// Reads every locale file at build time to report real key coverage (not a claim).
const files = import.meta.glob('../../i18n/locales/*/*.json', { eager: true }) as Record<
  string,
  { default: Record<string, unknown> }
>;
const resources: Record<string, Record<string, any>> = {};
const deep = (a: any, b: any): any => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b))
    o[k] = v && typeof v === 'object' && !Array.isArray(v) ? deep(o[k] ?? {}, v) : v;
  return o;
};
for (const [path, mod] of Object.entries(files)) {
  const code = path.split('/').slice(-2)[0];
  resources[code] = deep(resources[code] ?? {}, mod.default);
}

export default function Coverage() {
  const { t } = useTranslation();
  const rows = computeCoverage(resources);
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className={s.cov}>
        <thead>
          <tr>
            <th>{t('about.cov.language')}</th>
            <th>{t('about.cov.status')}</th>
            <th>{t('about.cov.core')}</th>
            <th>{t('about.cov.all')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code}>
              <td>{r.name}</td>
              <td>
                <Pill tone={r.status === 'translated' ? 'good' : r.status === 'machine' ? 'warn' : 'neutral'}>
                  {t(`lang.status.${r.status}`, { fallback: '' })}
                </Pill>
              </td>
              <td>
                {r.corePct}% ({r.coreKeys}/{r.coreTotal})
              </td>
              <td>
                {r.pct}% ({r.keys}/{r.total})
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
