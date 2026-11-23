import React, { useState } from 'react';
import { UnifiedNotification, PortalType } from '../../types';
import { Bell, CheckCheck, Plus, Copy, CalendarPlus, Check, ArrowLeft } from 'lucide-react';

interface UnifiedNotificationsViewProps {
  notifications: UnifiedNotification[];
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onCreateTodoFromNotification: (notif: UnifiedNotification) => void;
  onAddEventFromNotification: (notif: UnifiedNotification) => void;
  onCopyExcerpt: (text: string) => void;
  onBackToCalendar?: () => void;
}

export const UnifiedNotificationsView: React.FC<UnifiedNotificationsViewProps> = ({
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onCreateTodoFromNotification,
  onAddEventFromNotification,
  onCopyExcerpt,
  onBackToCalendar
}) => {
  const [filterPortal, setFilterPortal] = useState<string>('all');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Strictly filter out any Alice or Valutami notifications
  const allowedNotifications = notifications.filter(
    n => n.portal !== 'Alice' && n.portal !== 'Valutami'
  );

  const filtered = allowedNotifications.filter(n => {
    if (onlyUnread && n.isRead) return false;
    if (filterPortal === 'all') return true;
    return n.portal === filterPortal;
  });

  const getPortalStyle = (portal: PortalType) => {
    switch (portal) {
      case 'Moodle':
        return 'bg-orange-50 text-orange-800 border-orange-200';
      case 'Teams':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'Email':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-50 text-slate-800 border-slate-200';
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (typeof document !== 'undefined') {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
    } catch {
      // Fallback
      try {
        if (typeof document !== 'undefined') {
          const textArea = document.createElement('textarea');
          textArea.value = text;
          document.body.appendChild(textArea);
          textArea.select();
          document.execCommand('copy');
          document.body.removeChild(textArea);
        }
      } catch {
        // Silently continue to toast notification
      }
    }
    onCopyExcerpt(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Notifications Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          {onBackToCalendar && (
            <button
              onClick={onBackToCalendar}
              className="text-slate-600 hover:text-blue-700 p-1 -ml-1 rounded-lg hover:bg-slate-100 transition-colors"
              title="Torna al Calendario"
              aria-label="Torna al Calendario"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <Bell size={16} className="text-blue-600 shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Centro Notifiche ({filtered.length})
            </h2>
          </div>
        </div>

        <button
          onClick={onMarkAllAsRead}
          className="text-xs text-blue-700 hover:text-blue-900 font-bold flex items-center gap-1 transition-colors"
        >
          <CheckCheck size={14} />
          <span>Segna tutti letti</span>
        </button>
      </div>

      {/* Filter bar - Portal options without Alice and Valutami */}
      <div className="flex items-center justify-between gap-2 text-xs overflow-x-auto pb-0.5">
        <div className="flex items-center gap-1.5">
          {['all', 'Moodle', 'Teams', 'Email'].map((p) => (
            <button
              key={p}
              onClick={() => setFilterPortal(p)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                filterPortal === p
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p === 'all' ? 'Tutti' : p}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 text-xs text-slate-700 font-medium cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(e) => setOnlyUnread(e.target.checked)}
            className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
          />
          <span>Non letti</span>
        </label>
      </div>

      {/* Notification items */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200 font-medium">
            Nessun avviso presente con i filtri selezionati.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`border rounded-xl p-3.5 transition-colors ${
                item.isRead
                  ? 'bg-white border-slate-200 text-slate-700'
                  : 'bg-blue-50/40 border-blue-200 text-slate-900 shadow-2xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded border ${getPortalStyle(
                      item.portal
                    )}`}
                  >
                    {item.portal}
                  </span>
                  {item.course && (
                    <span className="text-xs text-slate-700 font-bold">
                      {item.course}
                    </span>
                  )}
                  {!item.isRead && (
                    <span
                      className="w-2 h-2 rounded-full bg-blue-600"
                      title="Nuovo avviso non letto"
                    />
                  )}
                </div>

                <span className="text-xs text-slate-600 font-mono font-medium">
                  {new Date(item.timestamp).toLocaleTimeString('it-IT', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>

              <div className="font-bold text-sm text-slate-900 mb-1.5 leading-snug">
                {item.title}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed mb-3">
                {item.excerpt}
              </p>

              {/* Action row */}
              <div className="flex items-center justify-between border-t border-slate-200/80 pt-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => onCreateTodoFromNotification(item)}
                    className="text-blue-700 hover:text-blue-900 font-bold flex items-center gap-1 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors border border-blue-200"
                  >
                    <Plus size={13} /> Crea To-Do
                  </button>

                  {item.suggestedAction?.type === 'add_event' && (
                    <button
                      onClick={() => onAddEventFromNotification(item)}
                      className="text-emerald-800 hover:text-emerald-950 font-bold flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg transition-colors border border-emerald-200"
                    >
                      <CalendarPlus size={13} /> {item.suggestedAction.label}
                    </button>
                  )}

                  <button
                    onClick={() => handleCopy(item.id, `${item.title}: ${item.excerpt}`)}
                    className="text-slate-600 hover:text-slate-900 font-semibold flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
                    title="Copia negli appunti"
                  >
                    {copiedId === item.id ? (
                      <span className="text-emerald-700 flex items-center gap-1 font-bold">
                        <Check size={13} /> Copiato!
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Copy size={13} /> Copia
                      </span>
                    )}
                  </button>
                </div>

                {!item.isRead && (
                  <button
                    onClick={() => onMarkAsRead(item.id)}
                    className="text-slate-600 hover:text-slate-900 font-semibold text-xs transition-colors"
                  >
                    Segna letto
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
