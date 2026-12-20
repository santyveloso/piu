import { Icon, type IconName } from './Icon';

export type ElderTab = 'chat' | 'today' | 'family' | 'contacts';

const TABS: { id: ElderTab; label: string; icon: IconName }[] = [
  { id: 'chat', label: 'Conversa', icon: 'chat' },
  { id: 'today', label: 'Hoje', icon: 'calendar' },
  { id: 'family', label: 'Família', icon: 'people' },
  { id: 'contacts', label: 'Contactos', icon: 'phone' },
];

interface TabBarProps {
  active: ElderTab;
  todayHasSomething: boolean;
  onSelect: (tab: ElderTab) => void;
}

export function TabBar({ active, todayHasSomething, onSelect }: TabBarProps) {
  return (
    <nav className="pu-tabs" aria-label="Navegação principal">
      {TABS.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            className={`pu-tab${isActive ? ' pu-tab--active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}
          >
            <span className="pu-tab-icon">
              <Icon name={tab.icon} size={26} strokeWidth={isActive ? 2.4 : 2} />
              {tab.id === 'today' && todayHasSomething && <i className="pu-tab-dot" />}
            </span>
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
