import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Lock,
  Puzzle,
  Sparkles,
  PanelRight,
  PanelRightClose,
  Maximize2,
  ExternalLink
} from 'lucide-react';

interface BrowserToolbarProps {
  currentUrl: string;
  onRefresh?: () => void;
  isExtensionOpen: boolean;
  toggleExtension: () => void;
  unreadCount: number;
  onQuickScan: () => void;
  isScanning: boolean;
  extensionMode: 'docked' | 'popup' | 'fullscreen';
  setExtensionMode: (mode: 'docked' | 'popup' | 'fullscreen') => void;
}

export const BrowserToolbar: React.FC<BrowserToolbarProps> = ({
  currentUrl,
  onRefresh,
  isExtensionOpen,
  toggleExtension,
  unreadCount,
  onQuickScan,
  isScanning,
  extensionMode,
  setExtensionMode
}) => {
  return (
    <div className="bg-[#f1f5f9] border-b border-slate-300 px-3 py-2 flex items-center justify-between gap-3 text-slate-700 select-none">
      {/* Navigation Buttons */}
      <div className="flex items-center gap-1">
        <button
          className="p-1.5 rounded-md hover:bg-slate-200 text-slate-500 disabled:opacity-40 transition-colors"
          title="Indietro"
        >
          <ArrowLeft size={15} />
        </button>
        <button
          className="p-1.5 rounded-md hover:bg-slate-200 text-slate-500 disabled:opacity-40 transition-colors"
          title="Avanti"
        >
          <ArrowRight size={15} />
        </button>
        <button
          onClick={onRefresh}
          className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 transition-colors"
          title="Ricarica scheda"
        >
          <RotateCw size={14} className={isScanning ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Omnibox / URL Bar */}
      <div className="flex-1 max-w-2xl bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-1 flex items-center gap-2 text-xs font-mono shadow-inner transition-colors">
        <Lock size={12} className="text-emerald-600 shrink-0" />
        <span className="text-slate-800 truncate select-all">{currentUrl}</span>
      </div>

      {/* Browser Extensions Area */}
      <div className="flex items-center gap-2">
        {/* Quick Scan AI Trigger */}
        <button
          onClick={onQuickScan}
          disabled={isScanning}
          className="bg-blue-600 hover:bg-blue-700 text-white font-sans text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-60"
          title="Scansiona la pagina con UniHub AI per estrarre prove in itinere e scadenze"
        >
          <Sparkles size={13} className={isScanning ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Scansiona AI</span>
        </button>

        {/* UniHub Extension Icon in Chrome Toolbar */}
        <div className="relative">
          <button
            onClick={toggleExtension}
            className={`relative p-1.5 rounded-md transition-all flex items-center gap-1 ${
              isExtensionOpen
                ? 'bg-blue-100 text-blue-700 border border-blue-300 ring-2 ring-blue-500/20'
                : 'hover:bg-slate-200 text-slate-700 border border-transparent'
            }`}
            title="UniHub — Estensione Universitaria"
          >
            {/* Minimalist Graduation / UniHub icon */}
            <div className="w-5 h-5 rounded bg-blue-600 text-white flex items-center justify-center font-bold text-[11px] shadow-xs">
              U
            </div>
            <span className="text-xs font-semibold hidden md:inline">UniHub</span>

            {/* Notification Badge */}
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-600 text-white font-mono text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* View Mode Toggle */}
        <button
          onClick={toggleExtension}
          className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 transition-colors"
          title={isExtensionOpen ? 'Chiudi pannello estensione' : 'Apri pannello estensione'}
        >
          {isExtensionOpen ? <PanelRightClose size={16} /> : <PanelRight size={16} />}
        </button>
      </div>
    </div>
  );
};

