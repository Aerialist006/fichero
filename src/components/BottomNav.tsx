import {
  Clock,
  Columns2,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import type { Translations } from '../lib/i18n';
import type { TabId } from '../types';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  roundsCount: number;
  t: Translations;
}

export function BottomNav({
  activeTab,
  onSelect,
  roundsCount,
  t,
}: BottomNavProps) {
  const stroke = 1.75;
  return (
    <nav className="bottom-nav" aria-label={t.mainNavAria}>
      <button
        type="button"
        className={`nav-item ${activeTab === 'table' ? 'active' : ''}`}
        aria-current={activeTab === 'table' ? 'page' : undefined}
        onClick={() => onSelect('table')}
      >
        <span className="nav-icon-wrap">
          <Columns2 size={18} strokeWidth={stroke} aria-hidden="true" />
        </span>
        <span>{t.navTable}</span>
      </button>

      <button
        type="button"
        className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
        aria-current={activeTab === 'history' ? 'page' : undefined}
        onClick={() => onSelect('history')}
      >
        <span className="nav-icon-wrap">
          <Clock size={18} strokeWidth={stroke} aria-hidden="true" />
          {roundsCount > 0 && (
            <span className="nav-badge tabular">
              {roundsCount > 99 ? '99+' : roundsCount}
            </span>
          )}
        </span>
        <span>{t.navHistory}</span>
      </button>

      <button
        type="button"
        className={`nav-item ${activeTab === 'rules' ? 'active' : ''}`}
        aria-current={activeTab === 'rules' ? 'page' : undefined}
        onClick={() => onSelect('rules')}
      >
        <span className="nav-icon-wrap">
          <SlidersHorizontal size={18} strokeWidth={stroke} aria-hidden="true" />
        </span>
        <span>{t.navRules}</span>
      </button>

      <button
        type="button"
        className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
        aria-current={activeTab === 'settings' ? 'page' : undefined}
        onClick={() => onSelect('settings')}
      >
        <span className="nav-icon-wrap">
          <Settings size={18} strokeWidth={stroke} aria-hidden="true" />
        </span>
        <span>{t.navSettings}</span>
      </button>
    </nav>
  );
}
