import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  createContact,
  createEvent,
  createReminder,
  deleteContact,
  deleteEvent,
  deleteReminder,
  fetchFamilyDashboard,
  resolveAlert,
  triggerReminder,
  verifyFamilyPin,
} from '../services/api';
import type { AgendaEvent, Contact, FamilyDashboard, Reminder, ReminderLogItem } from '../types/canary';
import { Icon, type IconName } from './Icon';
import { PiuArt } from './PiuArt';
import { useEscape } from './useEscape';
import { CANARY_NAME, avatarBackground, cleanTitle, initials, telHref } from './piu';

interface FamilyPanelProps {
  onBack: () => void;
}

type TabId = 'activity' | 'reminders' | 'events' | 'contacts';
type FormId = 'reminder' | 'event' | 'contact';
type Selected =
  | { kind: 'reminder'; item: Reminder }
  | { kind: 'event'; item: AgendaEvent }
  | { kind: 'contact'; item: Contact };

const PIN_KEY = 'piu_family_pin';

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'activity', label: 'Atividade', icon: 'clock' },
  { id: 'reminders', label: 'Lembretes', icon: 'pill' },
  { id: 'events', label: 'Agenda', icon: 'calendar' },
  { id: 'contacts', label: 'Contactos', icon: 'people' },
];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function localIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function clock(iso: string): string {
  const d = new Date(iso);
  return `${d.getHours()}:${pad(d.getMinutes())}`;
}

function shortTime(hhmm: string): string {
  return hhmm.replace(/^0(\d)/, '$1');
}

/** "Hoje", "Ontem", "Amanhã" ou "sexta, 18 de dezembro". Recebe AAAA-MM-DD. */
function dayLabel(isoDay: string): string {
  const now = new Date();
  for (const [offset, label] of [[0, 'Hoje'], [-1, 'Ontem'], [1, 'Amanhã']] as const) {
    if (isoDay === localIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))) return label;
  }
  const [y, m, d] = isoDay.split('-').map(Number);
  const text = new Date(y, m - 1, d).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function groupByDay<T>(items: T[], dayOf: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const day = dayOf(item);
    groups.set(day, [...(groups.get(day) ?? []), item]);
  }
  return [...groups];
}

function logText(log: ReminderLogItem): string {
  if (log.status === 'confirmed') return log.responded_at ? `Disse às ${clock(log.responded_at)} que tomou` : 'Disse que tomou';
  if (log.status === 'snoozed') return 'Pediu para lembrar mais tarde';
  if (log.status === 'missed') return 'Sem resposta';
  return 'À espera de resposta';
}

const LOG_ICON: Record<ReminderLogItem['status'], IconName> = {
  confirmed: 'check',
  snoozed: 'clock',
  missed: 'close',
  pending: 'clock',
};

export function FamilyPanel({ onBack }: FamilyPanelProps) {
  const [pinInput, setPinInput] = useState('');
  const [pin, setPin] = useState<string | null>(() => sessionStorage.getItem(PIN_KEY));
  const [authError, setAuthError] = useState('');
  const [dashboard, setDashboard] = useState<FamilyDashboard | null>(null);
  const [tab, setTab] = useState<TabId>('activity');
  const [form, setForm] = useState<FormId | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [notice, setNotice] = useState('');

  const loadDashboard = useCallback(async (activePin: string) => {
    try {
      setDashboard(await fetchFamilyDashboard(activePin));
    } catch {
      sessionStorage.removeItem(PIN_KEY);
      setPin(null);
      setDashboard(null);
      setAuthError('Não foi possível entrar. Tente novamente.');
    }
  }, []);

  useEffect(() => {
    if (pin) void loadDashboard(pin);
  }, [pin, loadDashboard]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setAuthError('');
    if (!(await verifyFamilyPin(pinInput))) {
      setAuthError('O PIN não está certo. Tente novamente.');
      return;
    }
    sessionStorage.setItem(PIN_KEY, pinInput);
    setPin(pinInput);
    setPinInput('');
  }

  /** Faz a ação, atualiza o painel e fecha a folha. Se falhar, a folha fica aberta. */
  async function run(action: () => Promise<void>, done: string) {
    if (!pin) return;
    try {
      await action();
    } catch {
      setNotice('Não ficou guardado. Tente outra vez.');
      return;
    }
    setForm(null);
    setSelected(null);
    if (done) setNotice(done);
    await loadDashboard(pin);
  }

  if (!pin || !dashboard) {
    return (
      <div className="pu">
        <header className="fa-header">
          <button type="button" className="pu-icon-btn" aria-label={`Voltar ao ${CANARY_NAME}`} onClick={onBack}>
            <Icon name="back" size={26} strokeWidth={2.4} />
          </button>
        </header>
        <main className="pu-main">
          {pin ? (
            <p className="fa-loading">Um momento…</p>
          ) : (
            <form className="fa-login" onSubmit={(e) => void handleLogin(e)}>
              <PiuArt pose="standing" />
              <h1>Área da família</h1>
              <p>Acompanhe o dia e ajude a preparar lembretes e contactos.</p>
              <label className="fa-field">
                <span>PIN da família</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  required
                />
              </label>
              {authError && <p className="fa-login-error" role="alert">{authError}</p>}
              <button type="submit" className="pu-btn pu-btn--primary">Entrar</button>
              <small>Na demonstração, o PIN é 1234.</small>
            </form>
          )}
        </main>
      </div>
    );
  }

  const openAlerts = dashboard.alerts.filter((a) => !a.is_resolved);
  const logs = [...dashboard.logs].sort((a, b) => b.scheduled_for.localeCompare(a.scheduled_for));
  const reminders = [...dashboard.reminders].sort((a, b) => a.time_hhmm.localeCompare(b.time_hhmm));
  const events = dashboard.events
    .filter((e) => e.event_date >= localIso(new Date()))
    .sort((a, b) => `${a.event_date}${a.event_time ?? ''}`.localeCompare(`${b.event_date}${b.event_time ?? ''}`));

  return (
    <div className="pu">
      <header className="fa-header">
        <button type="button" className="pu-icon-btn" aria-label={`Voltar ao ${CANARY_NAME}`} onClick={onBack}>
          <Icon name="back" size={26} strokeWidth={2.4} />
        </button>
        <span className="fa-header-title">Área da família</span>
        <button
          type="button"
          className="fa-text-btn"
          onClick={() => {
            sessionStorage.removeItem(PIN_KEY);
            setPin(null);
            setDashboard(null);
          }}
        >
          Sair
        </button>
      </header>

      <main key={tab} className="pu-main">
        <div className="pu-page">
          {tab === 'activity' && (
            <>
              <h1 className="pu-title">Atividade</h1>
              <p className="pu-subtitle">O que se passou nos últimos dias.</p>

              {openAlerts.length > 0 ? (
                <div className="pu-list">
                  {openAlerts.map((a) => (
                    <article key={a.id} className="fa-alert">
                      <strong>{a.kind === 'emergency' ? 'Pediu ajuda' : 'Medicação por confirmar'}</strong>
                      <p>{cleanTitle(a.message)}</p>
                      <small>
                        {dayLabel(localIso(new Date(a.created_at)))}, {clock(a.created_at)}
                      </small>
                      <button
                        type="button"
                        className="pu-btn"
                        onClick={() => void run(() => resolveAlert(pin, a.id), '')}
                      >
                        <Icon name="check" size={20} strokeWidth={2.6} />
                        Já tratei disto
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <section className="pu-peace">
                  <PiuArt pose="allDone" />
                  <div>
                    <h2>Sem avisos.</h2>
                    <p>Se algo precisar de si, aparece aqui.</p>
                  </div>
                </section>
              )}

              {logs.length === 0 && <p className="pu-empty">Ainda não há registos de medicação.</p>}
              {groupByDay(logs, (l) => localIso(new Date(l.scheduled_for))).map(([day, items]) => (
                <section key={day}>
                  <h2 className="pu-section-title">{dayLabel(day)}</h2>
                  <div className="pu-card-list">
                    {items.map((log) => (
                      <div key={log.id} className="pu-line">
                        <span className={`fa-status fa-status--${log.status}`}>
                          <Icon name={LOG_ICON[log.status]} size={18} strokeWidth={2.6} />
                        </span>
                        <span className="pu-line-text">
                          <strong>{cleanTitle(log.reminder_title || 'Lembrete')}</strong>
                          <small>{logText(log)}</small>
                        </span>
                        <span className="fa-when">{clock(log.scheduled_for)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}

          {tab === 'reminders' && (
            <>
              <PageTitle title="Lembretes" onNew={() => setForm('reminder')} />
              <p className="pu-subtitle">Todos os dias, a estas horas.</p>
              {reminders.length === 0 && <p className="pu-empty">Ainda não há lembretes.</p>}
              <div className="pu-card-list">
                {reminders.map((r) => (
                  <ItemButton
                    key={r.id}
                    time={shortTime(r.time_hhmm)}
                    title={cleanTitle(r.title)}
                    note={r.notes}
                    onClick={() => setSelected({ kind: 'reminder', item: r })}
                  />
                ))}
              </div>
            </>
          )}

          {tab === 'events' && (
            <>
              <PageTitle title="Agenda" onNew={() => setForm('event')} />
              <p className="pu-subtitle">Consultas, visitas e chamadas.</p>
              {events.length === 0 && <p className="pu-empty">Não há nada marcado.</p>}
              {groupByDay(events, (e) => e.event_date).map(([day, items]) => (
                <section key={day}>
                  <h2 className="pu-section-title">{dayLabel(day)}</h2>
                  <div className="pu-card-list">
                    {items.map((e) => (
                      <ItemButton
                        key={e.id}
                        time={e.event_time ? shortTime(e.event_time) : ''}
                        title={cleanTitle(e.title)}
                        note={e.notes}
                        onClick={() => setSelected({ kind: 'event', item: e })}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}

          {tab === 'contacts' && (
            <>
              <PageTitle title="Contactos" onNew={() => setForm('contact')} />
              <p className="pu-subtitle">Para ligar com um só toque.</p>
              {dashboard.contacts.length === 0 && <p className="pu-empty">Ainda não há contactos.</p>}
              <div className="pu-card-list">
                {dashboard.contacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="pu-line fa-row-btn"
                    onClick={() => setSelected({ kind: 'contact', item: c })}
                  >
                    <span className="pu-photo" style={{ background: avatarBackground(c.id) }}>
                      {initials(c.name)}
                    </span>
                    <span className="pu-line-text">
                      <strong>{c.name}</strong>
                      <small>
                        {[c.relationship_label, c.is_emergency && 'Emergência'].filter(Boolean).join(' · ') || c.phone}
                      </small>
                    </span>
                    <Icon name="chevron" size={18} className="fa-chev" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </main>

      {notice && <div className="fa-notice" role="status">{notice}</div>}

      <nav className="pu-tabs" aria-label="Secções da área da família">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`pu-tab${tab === t.id ? ' pu-tab--active' : ''}`}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            <span className="pu-tab-icon">
              <Icon name={t.icon} size={26} />
              {t.id === 'activity' && openAlerts.length > 0 && <span className="pu-tab-dot" />}
            </span>
            {t.label}
          </button>
        ))}
      </nav>

      {form === 'reminder' && (
        <Sheet title="Novo lembrete" onClose={() => setForm(null)}>
          <ReminderForm onSave={(data) => run(() => createReminder(pin, data), 'Lembrete guardado.')} />
        </Sheet>
      )}
      {form === 'event' && (
        <Sheet title="Nova marcação" onClose={() => setForm(null)}>
          <EventForm onSave={(data) => run(() => createEvent(pin, data), 'Marcação guardada.')} />
        </Sheet>
      )}
      {form === 'contact' && (
        <Sheet title="Novo contacto" onClose={() => setForm(null)}>
          <ContactForm onSave={(data) => run(() => createContact(pin, data), 'Contacto guardado.')} />
        </Sheet>
      )}

      {selected?.kind === 'reminder' && (
        <Sheet title={cleanTitle(selected.item.title)} onClose={() => setSelected(null)}>
          <p className="fa-detail">
            Todos os dias às {shortTime(selected.item.time_hhmm)}. Se não houver resposta em{' '}
            {selected.item.grace_minutes} minutos, a família é avisada.
          </p>
          <button
            type="button"
            className="pu-btn pu-btn--soft"
            onClick={() =>
              void run(() => triggerReminder(pin, selected.item.id), `O ${CANARY_NAME} vai lembrar agora.`)
            }
          >
            Lembrar agora
          </button>
          <RemoveButton onConfirm={() => run(() => deleteReminder(pin, selected.item.id), '')} />
        </Sheet>
      )}
      {selected?.kind === 'event' && (
        <Sheet title={cleanTitle(selected.item.title)} onClose={() => setSelected(null)}>
          <p className="fa-detail">
            {dayLabel(selected.item.event_date)}
            {selected.item.event_time && ` às ${shortTime(selected.item.event_time)}`}. {selected.item.notes}
          </p>
          <RemoveButton onConfirm={() => run(() => deleteEvent(pin, selected.item.id), '')} />
        </Sheet>
      )}
      {selected?.kind === 'contact' && (
        <Sheet title={selected.item.name} onClose={() => setSelected(null)}>
          <p className="fa-detail">
            {[selected.item.relationship_label, selected.item.phone].filter(Boolean).join(' · ')}
          </p>
          <a className="pu-btn pu-btn--soft" href={telHref(selected.item.phone)}>
            <Icon name="phone" size={20} />
            Ligar
          </a>
          <RemoveButton onConfirm={() => run(() => deleteContact(pin, selected.item.id), '')} />
        </Sheet>
      )}
    </div>
  );
}

function PageTitle({ title, onNew }: { title: string; onNew: () => void }) {
  return (
    <div className="fa-title-row">
      <h1 className="pu-title">{title}</h1>
      <button type="button" className="fa-new" onClick={onNew}>
        <Icon name="plus" size={18} strokeWidth={2.6} />
        Novo
      </button>
    </div>
  );
}

function ItemButton({ time, title, note, onClick }: { time: string; title: string; note: string; onClick: () => void }) {
  return (
    <button type="button" className="pu-item fa-item-btn" onClick={onClick}>
      {time && <span className="pu-item-time">{time}</span>}
      <span className="pu-item-text">
        <strong>{title}</strong>
        {note && <small>{note}</small>}
      </span>
      <Icon name="chevron" size={18} className="fa-chev" />
    </button>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);

  return (
    <div className="pu-sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="pu-sheet fa-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fa-sheet-top">
          <h2>{title}</h2>
          <button type="button" className="pu-icon-btn" aria-label="Fechar" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Remover pede sempre um segundo toque. */
function RemoveButton({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  return (
    <button
      type="button"
      className={`pu-btn fa-remove${asking ? ' fa-remove--sure' : ''}`}
      onClick={() => (asking ? void onConfirm() : setAsking(true))}
    >
      {asking ? 'Toque outra vez para remover' : 'Remover'}
    </button>
  );
}

/** Impede guardar duas vezes com um duplo toque. */
function useSaving(save: () => Promise<void>) {
  const [saving, setSaving] = useState(false);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    await save();
    setSaving(false);
  }
  return { saving, onSubmit };
}

function ReminderForm({ onSave }: { onSave: (data: Parameters<typeof createReminder>[1]) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [grace, setGrace] = useState(30);
  const [notes, setNotes] = useState('');
  const { saving, onSubmit } = useSaving(() =>
    onSave({ title: title.trim(), time_hhmm: time, notes: notes.trim(), grace_minutes: grace })
  );
  return (
    <form className="fa-form" onSubmit={(e) => void onSubmit(e)}>
      <label className="fa-field">
        <span>O que é para lembrar</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Comprimido da tensão" pattern=".*\S.*" required />
      </label>
      <div className="fa-form-row">
        <label className="fa-field">
          <span>Hora</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </label>
        <label className="fa-field">
          <span>Avisar família após</span>
          <select value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
            <option value={15}>15 min</option>
            <option value={30}>30 min</option>
            <option value={60}>1 hora</option>
            <option value={120}>2 horas</option>
          </select>
        </label>
      </div>
      <label className="fa-field">
        <span>Nota (opcional)</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Depois do pequeno-almoço" />
      </label>
      <button type="submit" className="pu-btn pu-btn--primary" disabled={saving}>Guardar</button>
    </form>
  );
}

function EventForm({ onSave }: { onSave: (data: Parameters<typeof createEvent>[1]) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => localIso(new Date()));
  const [time, setTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const { saving, onSubmit } = useSaving(() =>
    onSave({ title: title.trim(), event_date: date, event_time: time || null, notes: notes.trim() })
  );
  return (
    <form className="fa-form" onSubmit={(e) => void onSubmit(e)}>
      <label className="fa-field">
        <span>O que é</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Consulta de cardiologia" pattern=".*\S.*" required />
      </label>
      <div className="fa-form-row">
        <label className="fa-field">
          <span>Dia</span>
          <input type="date" value={date} min={localIso(new Date())} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="fa-field">
          <span>Hora</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      <label className="fa-field">
        <span>Nota (opcional)</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="A Ana vai buscar às 10:00" />
      </label>
      <button type="submit" className="pu-btn pu-btn--primary" disabled={saving}>Guardar</button>
    </form>
  );
}

function ContactForm({ onSave }: { onSave: (data: Parameters<typeof createContact>[1]) => Promise<void> }) {
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [emergency, setEmergency] = useState(false);
  const { saving, onSubmit } = useSaving(() =>
    onSave({
      name: name.trim(),
      relationship_label: relationship.trim(),
      phone: phone.trim(),
      is_emergency: emergency,
    })
  );
  return (
    <form className="fa-form" onSubmit={(e) => void onSubmit(e)}>
      <label className="fa-field">
        <span>Nome</span>
        <input value={name} onChange={(e) => setName(e.target.value)} pattern=".*\S.*" required />
      </label>
      <label className="fa-field">
        <span>Quem é</span>
        <input value={relationship} onChange={(e) => setRelationship(e.target.value)} placeholder="Filha, vizinho, médica" />
      </label>
      <label className="fa-field">
        <span>Telefone</span>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} pattern=".*\S.*" required />
      </label>
      <label className="fa-check">
        <input type="checkbox" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} />
        Contacto de emergência
      </label>
      <button type="submit" className="pu-btn pu-btn--primary" disabled={saving}>Guardar</button>
    </form>
  );
}
