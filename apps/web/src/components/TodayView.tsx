import type { ElderOverview } from '../services/api';
import { Icon } from './Icon';
import { PiuArt } from './PiuArt';
import { cleanTitle } from './piu';

interface TodayViewProps {
  overview: ElderOverview | null;
  onConfirmDue: (logId: number) => void;
  onSnoozeDue: (logId: number) => void;
}

interface DayItem {
  key: string;
  time: string;
  title: string;
  note: string;
  /** Só os lembretes avisam na hora; a agenda não. */
  isReminder: boolean;
}

function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatLongDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const text = date.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function shortTime(hhmm: string): string {
  return hhmm.replace(/^0(\d)/, '$1');
}

/** «Chamada com a Ana» → «chamada com a Ana». */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function TodayView({ overview, onConfirmDue, onSnoozeDue }: TodayViewProps) {
  const today = todayIso();
  const due = overview?.due_reminder ?? null;

  const items: DayItem[] = overview
    ? [
        ...overview.reminders
          .filter((r) => r.is_active)
          .map((r) => ({
            key: `r-${r.id}`,
            time: r.time_hhmm,
            title: cleanTitle(r.title),
            note: r.notes,
            isReminder: true,
          })),
        ...overview.events
          .filter((e) => e.event_date === today)
          .map((e) => ({
            key: `e-${e.id}`,
            time: e.event_time ?? '',
            title: cleanTitle(e.title),
            note: e.notes,
            isReminder: false,
          })),
      ].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
    : [];

  const now = nowHHMM();
  const next = items.find((i) => i.time && i.time >= now);

  return (
    <div className="pu-page pu-today">
      <section className={`pu-hero${due ? ' pu-hero--due' : ''}`}>
        <p className="pu-hero-date">{formatLongDate(today)}</p>
        {due ? (
          <>
            <h1>Está na hora: {lowerFirst(cleanTitle(due.title))}</h1>
            <p className="pu-hero-sub">{due.notes || 'Quando puder, com calma.'}</p>
          </>
        ) : !overview ? (
          // Sem dados não se diz nada sobre o dia: pode haver um comprimido por tomar.
          <>
            <h1>A ver o seu dia…</h1>
            <p className="pu-hero-sub">Se demorar, veja se tem internet.</p>
          </>
        ) : next ? (
          <>
            <h1>A seguir: {lowerFirst(next.title)}</h1>
            <p className="pu-hero-sub">
              Às {shortTime(next.time)}.{next.isReminder && ' Eu lembro na altura.'}
            </p>
          </>
        ) : (
          <>
            <h1>{items.length > 0 ? 'Não tem mais nada marcado' : 'Hoje não tem nada marcado'}</h1>
            <p className="pu-hero-sub">Se precisar, estou aqui.</p>
          </>
        )}
        <PiuArt pose={due ? 'reminder' : overview && !next ? 'greeting' : 'standing'} className="pu-hero-art" />
      </section>

      {due && (
        <div className="pu-due-actions">
          <button type="button" className="pu-btn pu-btn--primary" onClick={() => onConfirmDue(due.log_id)}>
            <Icon name="check" size={22} strokeWidth={2.6} />
            Já tomei
          </button>
          <button type="button" className="pu-btn pu-btn--soft" onClick={() => onSnoozeDue(due.log_id)}>
            Daqui a 15 min
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="pu-card-list">
          {items.map((item) => {
            const isPast = item.time !== '' && item.time < now;
            return (
              <article
                key={item.key}
                className={`pu-item${item === next ? ' pu-item--next' : ''}${isPast ? ' pu-item--past' : ''}`}
              >
                <span className="pu-item-time">{item.time ? shortTime(item.time) : 'Hoje'}</span>
                <span className="pu-item-text">
                  <strong>{item.title}</strong>
                  {item.note && <small>{item.note}</small>}
                </span>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
