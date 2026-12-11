import { Link, useLocation } from 'react-router-dom';
import { t } from '@/i18n/t';

export default function NotFound() {
  const { pathname } = useLocation();
  return (
    <section aria-labelledby="not-found-title" className="mx-auto max-w-xl space-y-4 py-12">
      <h1 id="not-found-title" className="text-2xl font-semibold text-foreground">{t('notFound.title')}</h1>
      <p className="text-sm text-muted">{t('notFound.description', { path: pathname })}</p>
      <Link to="/today" className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
        {t('notFound.action')}
      </Link>
    </section>
  );
}
