import React from 'react';
import { MoodlePage } from './MoodlePage';
import { TeamsPage } from './TeamsPage';
import { AlicePage } from './AlicePage';
import { AgendaDidatticaPage } from './AgendaDidatticaPage';
import { CustomTextPage } from './CustomTextPage';
import { BrowserToolbar } from './BrowserToolbar';
import { Globe, Plus, X } from 'lucide-react';

export type PortalTabId = 'moodle' | 'teams' | 'alice' | 'agenda' | 'custom';

export interface TabConfig {
  id: PortalTabId;
  title: string;
  url: string;
  iconLetter: string;
  iconBg: string;
}

export const BROWSER_TABS: TabConfig[] = [
  {
    id: 'moodle',
    title: 'Moodle · Basi di Dati',
    url: 'https://elearning.unipi.it/course/view.php?id=3829',
    iconLetter: 'M',
    iconBg: 'bg-orange-500'
  },
  {
    id: 'teams',
    title: 'Teams · Canale Generale',
    url: 'https://teams.microsoft.com/l/channel/19%3Aing-inf-generale',
    iconLetter: 'T',
    iconBg: 'bg-indigo-600'
  },
  {
    id: 'alice',
    title: 'Alice · Portale Studenti',
    url: 'https://www.studenti.unipi.it/Home.do',
    iconLetter: 'A',
    iconBg: 'bg-blue-600'
  },
  {
    id: 'agenda',
    title: 'Agenda Didattica UniPi',
    url: 'https://agendadidattica.unipi.it/orario-lezioni',
    iconLetter: 'U',
    iconBg: 'bg-red-700'
  },
  {
    id: 'custom',
    title: 'Test AI Libero (Custom)',
    url: 'https://unihub.local/sandbox/test-avviso',
    iconLetter: '✦',
    iconBg: 'bg-emerald-600'
  }
];

interface BrowserWindowProps {
  activeTab: PortalTabId;
  setActiveTab: (tab: PortalTabId) => void;
  customText: string;
  setCustomText: (text: string) => void;
  onScanRequest: () => void;
  isScanning: boolean;
  isExtensionOpen: boolean;
  toggleExtension: () => void;
  unreadCount: number;
  extensionMode: 'docked' | 'popup' | 'fullscreen';
  setExtensionMode: (mode: 'docked' | 'popup' | 'fullscreen') => void;
}

export const BrowserWindow: React.FC<BrowserWindowProps> = ({
  activeTab,
  setActiveTab,
  customText,
  setCustomText,
  onScanRequest,
  isScanning,
  isExtensionOpen,
  toggleExtension,
  unreadCount,
  extensionMode,
  setExtensionMode
}) => {
  const currentTabConfig = BROWSER_TABS.find(t => t.id === activeTab) || BROWSER_TABS[0];

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-200 overflow-hidden shadow-2xl rounded-xl border border-slate-300">
      {/* Browser Tab Bar */}
      <div className="bg-[#e2e8f0] px-3 pt-2 flex items-center gap-1.5 border-b border-slate-300 select-none overflow-x-auto">
        {/* macOS-style window controls */}
        <div className="flex items-center gap-1.5 mr-3 shrink-0">
          <div className="w-3 h-3 rounded-full bg-rose-400 border border-rose-500/30" />
          <div className="w-3 h-3 rounded-full bg-amber-400 border border-amber-500/30" />
          <div className="w-3 h-3 rounded-full bg-emerald-400 border border-emerald-500/30" />
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center gap-1 flex-1">
          {BROWSER_TABS.map(tab => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-xs font-medium transition-all max-w-[210px] truncate border-t border-x ${
                  isActive
                    ? 'bg-[#f1f5f9] text-slate-900 border-slate-300 shadow-xs'
                    : 'bg-slate-200/80 hover:bg-slate-300/70 text-slate-600 border-transparent'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded text-white text-[9px] font-bold flex items-center justify-center shrink-0 ${tab.iconBg}`}>
                  {tab.iconLetter}
                </span>
                <span className="truncate">{tab.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Browser Omnibox Toolbar */}
      <BrowserToolbar
        currentUrl={currentTabConfig.url}
        isExtensionOpen={isExtensionOpen}
        toggleExtension={toggleExtension}
        unreadCount={unreadCount}
        onQuickScan={onScanRequest}
        isScanning={isScanning}
        extensionMode={extensionMode}
        setExtensionMode={setExtensionMode}
      />

      {/* Render Active Web Page inside the Browser Window */}
      <div className="flex-1 overflow-y-auto bg-white">
        {activeTab === 'moodle' && <MoodlePage onScanRequest={onScanRequest} />}
        {activeTab === 'teams' && <TeamsPage onScanRequest={onScanRequest} />}
        {activeTab === 'alice' && <AlicePage onScanRequest={onScanRequest} />}
        {activeTab === 'agenda' && <AgendaDidatticaPage />}
        {activeTab === 'custom' && (
          <CustomTextPage
            customText={customText}
            setCustomText={setCustomText}
            onScanRequest={onScanRequest}
          />
        )}
      </div>
    </div>
  );
};

