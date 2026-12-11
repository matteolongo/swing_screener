import { useMemo } from 'react';
import { t } from '@/i18n/t';
import { useI18n } from '@/i18n/I18nProvider';
import WorkspaceIntro from '@/components/layout/WorkspaceIntro';
import Button from '@/components/common/Button';
import { useScreenerStore } from '@/stores/screenerStore';
import { useCalendarEventsQuery } from '@/features/calendar/hooks';
import type { CalendarEvent, EventSourceTag } from '@/features/calendar/types';

const SOURCE_TAGS = ['position', 'screener', 'economic', 'ipo'] as const satisfies readonly EventSourceTag[];

const SOURCE_STYLES: Record<EventSourceTag, { dot: string; badge: string }> = {
  position: {
    dot: 'bg-primary',
    badge: 'bg-primary/10 text-primary',
  },
  screener: {
    dot: 'bg-success',
    badge: 'bg-success/10 text-success',
  },
  economic: {
    dot: 'bg-warning',
    badge: 'bg-warning/10 text-warning',
  },
  ipo: {
    dot: 'bg-foreground/60',
    badge: 'bg-foreground/10 text-foreground',
  },
};

function formatDate(dateStr: string, locale: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

function EventRow({ event }: { event: CalendarEvent }) {
  const styles = SOURCE_STYLES[event.sourceTag];
  return (
    <div className="flex items-center gap-3 py-2">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${styles.dot}`} />
      <span className="flex-1 text-sm text-foreground">{event.title}</span>
      {event.ticker && (
        <span className="text-xs font-mono text-muted">{event.ticker}</span>
      )}
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles.badge}`}>
        {t(`calendarPage.legend.${event.sourceTag}` as any)}
      </span>
    </div>
  );
}

function DateGroup({ date, events, locale }: { date: string; events: CalendarEvent[]; locale: string }) {
  return (
    <div className="mb-4">
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
        {formatDate(date, locale)}
      </div>
      <div className="divide-y divide-border rounded-lg border border-border bg-surface px-4">
        {events.map((e, i) => (
          <EventRow key={`${e.date}-${e.ticker ?? 'eco'}-${i}`} event={e} />
        ))}
      </div>
    </div>
  );
}

export default function Calendar() {
  const daysAhead = 60;
  const { locale } = useI18n();
  const todayRun = useScreenerStore((state) => state.todayRun);
  const candidateTickers = todayRun?.result.candidates.map((candidate) => candidate.ticker) ?? [];
  const { data, isLoading, isError, isFetching, refetch } = useCalendarEventsQuery(daysAhead, candidateTickers);
  const hasWarnings = Boolean(data?.warnings.length);

  const grouped = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, CalendarEvent[]>();
    for (const event of data.events) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [data]);

  return (
    <div className="mx-auto min-w-0 max-w-[1440px] space-y-5 pb-8">
      <WorkspaceIntro label={t('sidebar.nav.workspace')} title={t('calendarPage.title')} description={t('calendarPage.subtitle')} />

      <div className="mb-6 flex flex-wrap gap-3">
        {SOURCE_TAGS.map((tag) => (
          <div key={tag} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${SOURCE_STYLES[tag].dot}`} />
            <span className="text-xs text-muted">
              {t(`calendarPage.legend.${tag}` as any)}
            </span>
          </div>
        ))}
      </div>

      {isLoading && (
        <p className="text-sm text-muted">{t('calendarPage.loadingText')}</p>
      )}
      {(isError || hasWarnings) && (
        <div role="alert" className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-4">
          <p className="text-sm text-foreground">
            {t(isError ? 'calendarPage.errorText' : data?.events.length ? 'calendarPage.partialText' : 'calendarPage.unavailableText')}
          </p>
          {data?.warnings.map((warning) => (
            <p key={warning.eventType} className="text-sm text-muted">
              {t(`calendarPage.sources.${warning.eventType}`)}
              {warning.tickers.length > 0 && `: ${warning.tickers.join(', ')}`}
            </p>
          ))}
          <Button variant="secondary" size="sm" disabled={isFetching} onClick={() => void refetch()}>
            {t('calendarPage.retry')}
          </Button>
        </div>
      )}
      {!isLoading && !isError && !hasWarnings && grouped.length === 0 && (
        <p className="text-sm text-muted">
          {t('calendarPage.empty' as any, { days: String(daysAhead) })}
        </p>
      )}
      {grouped.map(([date, events]) => (
        <DateGroup key={date} date={date} events={events} locale={locale} />
      ))}
    </div>
  );
}
