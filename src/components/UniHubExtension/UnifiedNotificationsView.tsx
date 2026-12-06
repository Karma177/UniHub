import React, { useState } from 'react';
import { UnifiedNotification, PortalType } from '../../types';
import { CheckCheck, CheckSquare, Copy, Calendar, Check, ArrowLeft, Users, Mail } from 'lucide-react';
import { filterAllowedNotifications } from '../../utils/syncNotifications';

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
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Esclude portali non implementati/rimossi (Alice, Valutami, Moodle)
  const allowedNotifications = filterAllowedNotifications(notifications);

  const filtered = allowedNotifications.filter(n => {
    if (filterPortal === 'all') return true;
    return n.portal === filterPortal;
  });

  const getPortalStyle = (portal: PortalType) => {
    switch (portal) {
      case 'Teams':
        return 'bg-indigo-50 text-indigo-800 border-indigo-200';
      case 'Google':
        return 'bg-blue-50 text-blue-800 border-blue-200';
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
      {/* Compact Toolbar: Back + Portal Icon Filters + Mark All Read Icon */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-0.5">
        <div className="flex items-center gap-1.5">
          {onBackToCalendar && (
            <button
              type="button"
              onClick={onBackToCalendar}
              className="text-slate-600 hover:text-blue-700 p-1.5 -ml-1 rounded-lg hover:bg-slate-100 transition-colors"
              title="Torna al Calendario"
              aria-label="Torna al Calendario"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          )}

          <div
            role="group"
            aria-label="Filtra notifiche per portale"
            className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200"
          >
            <button
              type="button"
              onClick={() => setFilterPortal('all')}
              aria-label="Tutti"
              title="Tutti"
              aria-pressed={filterPortal === 'all'}
              className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                filterPortal === 'all'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              Tutti
            </button>

            <button
              type="button"
              onClick={() => setFilterPortal('Teams')}
              aria-label="Teams"
              title="Teams"
              aria-pressed={filterPortal === 'Teams'}
              className={`p-1.5 rounded-md transition-colors flex items-center justify-center ${
                filterPortal === 'Teams'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users size={14} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setFilterPortal('Google')}
              aria-label="Google Calendar"
              title="Google Calendar"
              aria-pressed={filterPortal === 'Google'}
              className={`p-1.5 rounded-md transition-colors flex items-center justify-center ${
                filterPortal === 'Google'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Calendar size={14} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setFilterPortal('Email')}
              aria-label="Email"
              title="Email"
              aria-pressed={filterPortal === 'Email'}
              className={`p-1.5 rounded-md transition-colors flex items-center justify-center ${
                filterPortal === 'Email'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Mail size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onMarkAllAsRead}
          aria-label="Segna tutti letti"
          title="Segna tutti letti"
          className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors flex items-center justify-center shrink-0"
        >
          <CheckCheck size={15} aria-hidden="true" />
        </button>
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
                <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded border ${getPortalStyle(
                      item.portal
                    )}`}
                  >
                    {item.portal}
                  </span>
                  {item.course && (
                    <span className="text-xs text-slate-700 font-bold min-w-0 break-words [overflow-wrap:anywhere]">
                      {item.course}
                    </span>
                  )}
                  {!item.isRead && (
                    <span
                      className="w-2 h-2 rounded-full bg-blue-600 shrink-0"
                      title="Nuovo avviso non letto"
                    />
                  )}
                </div>

                <span className="text-xs text-slate-600 font-mono font-medium shrink-0">
                  {new Date(item.timestamp).toLocaleTimeString('it-IT', {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>

              <div className="font-bold text-sm text-slate-900 mb-1.5 leading-snug break-words [overflow-wrap:anywhere]">
                {item.title}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed mb-3 break-words [overflow-wrap:anywhere]">
                {item.excerpt}
              </p>

              {/* Icon-Only Action Row */}
              <div className="flex items-center justify-between border-t border-slate-200/80 pt-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCreateTodoFromNotification(item)}
                    aria-label="Crea To-Do"
                    title="Crea To-Do"
                    className="text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 p-1.5 rounded-lg transition-colors border border-blue-200 flex items-center justify-center"
                  >
                    <CheckSquare size={14} aria-hidden="true" />
                  </button>

                  {item.suggestedAction?.type === 'add_event' && (
                    <button
                      type="button"
                      onClick={() => onAddEventFromNotification(item)}
                      aria-label="Aggiungi a Calendario"
                      title={item.suggestedAction.label || 'Aggiungi a Calendario'}
                      className="text-emerald-800 hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100 p-1.5 rounded-lg transition-colors border border-emerald-200 flex items-center justify-center"
                    >
                      <Calendar size={14} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopy(item.id, `${item.title}: ${item.excerpt}`)}
                    aria-label={copiedId === item.id ? 'Copiato' : 'Copia'}
                    title={copiedId === item.id ? 'Copiato!' : 'Copia'}
                    className={`p-1.5 rounded-lg transition-colors flex items-center justify-center ${
                      copiedId === item.id
                        ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                    }`}
                  >
                    {copiedId === item.id ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                  </button>
                </div>

                {!item.isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkAsRead(item.id)}
                    aria-label="Segna letto"
                    title="Segna letto"
                    className="text-slate-600 hover:text-blue-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors flex items-center justify-center"
                  >
                    <Check size={14} aria-hidden="true" />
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
