import React, { useState } from 'react';
import { ClipboardSnippet } from '../../types';
import {
  Copy,
  Check,
  Plus,
  Trash2,
  Bookmark,
  Mail,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  FileText,
  Search,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface ClipboardViewProps {
  snippets: ClipboardSnippet[];
  onAddSnippet: (snippet: ClipboardSnippet) => void;
  onDeleteSnippet: (id: string) => void;
  onCopySuccessToast?: (text: string) => void;
}

export const ClipboardView: React.FC<ClipboardViewProps> = ({
  snippets,
  onAddSnippet,
  onDeleteSnippet,
  onCopySuccessToast
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState('Template Email');

  // Expanded and Revealed states
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  const isSensitive = (snip: ClipboardSnippet) => {
    const cat = (snip.category || '').toLowerCase();
    const lbl = snip.label.toLowerCase();
    return (
      cat.includes('codic') ||
      cat.includes('personali') ||
      lbl.includes('matricola') ||
      lbl.includes('password') ||
      lbl.includes('pin') ||
      lbl.includes('token')
    );
  };

  const getCategoryMeta = (category?: string) => {
    const cat = (category || '').toLowerCase();
    if (cat.includes('email')) {
      return {
        borderClass: 'border-l-indigo-600',
        icon: <Mail size={13} className="text-indigo-700 shrink-0" aria-hidden="true" />
      };
    }
    if (cat.includes('link')) {
      return {
        borderClass: 'border-l-sky-600',
        icon: <ExternalLink size={13} className="text-sky-700 shrink-0" aria-hidden="true" />
      };
    }
    if (cat.includes('codic')) {
      return {
        borderClass: 'border-l-amber-600',
        icon: <KeyRound size={13} className="text-amber-700 shrink-0" aria-hidden="true" />
      };
    }
    if (cat.includes('personali')) {
      return {
        borderClass: 'border-l-emerald-600',
        icon: <ShieldCheck size={13} className="text-emerald-700 shrink-0" aria-hidden="true" />
      };
    }
    return {
      borderClass: 'border-l-slate-400',
      icon: <FileText size={13} className="text-slate-600 shrink-0" aria-hidden="true" />
    };
  };

  const filteredSnippets = snippets.filter((s) => {
    const matchesCat = filterCategory === 'all' || s.category === filterCategory;
    const matchesQuery =
      searchQuery.trim() === '' ||
      s.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.text.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (onCopySuccessToast) onCopySuccessToast(text);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopiedId(id);
      if (onCopySuccessToast) onCopySuccessToast(text);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleReveal = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newText.trim()) return;

    const created: ClipboardSnippet = {
      id: 'clip-' + Math.random().toString(36).substring(2, 9),
      label: newLabel.trim(),
      text: newText.trim(),
      category: newCategory,
      createdAt: new Date().toISOString()
    };

    onAddSnippet(created);
    setNewLabel('');
    setNewText('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Header with Title, Search and Category filters */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5">
            <Bookmark size={15} className="text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Appunti
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            aria-label="Aggiungi appunto"
            title="Aggiungi appunto"
            className="bg-blue-700 hover:bg-blue-800 text-white p-1.5 rounded-lg flex items-center justify-center transition-colors shadow-2xs"
          >
            <Plus size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Search bar + Category filter in a compact row */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Cerca negli appunti..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium"
            />
          </div>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filtra appunti per categoria"
            title="Filtra appunti per categoria"
            className="text-xs bg-white border border-slate-300 rounded-lg px-2 py-1 text-slate-800 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-600 shrink-0 max-w-[135px] sm:max-w-none"
          >
            <option value="all">Tutte</option>
            <option value="Template Email">Template Email</option>
            <option value="Link Utili">Link Utili</option>
            <option value="Codici Accesso">Codici Accesso</option>
            <option value="Dati Personali">Dati Personali</option>
            <option value="Altro">Altro</option>
          </select>
        </div>
      </div>

      {/* Add new snippet form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="bg-slate-50 border border-slate-300 rounded-xl p-3.5 space-y-2.5 text-xs shadow-2xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="min-w-0">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Etichetta *</label>
              <input
                type="text"
                required
                placeholder="Es. Formula richiesta ricevimento..."
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Categoria</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-medium"
              >
                <option value="Template Email">Template Email</option>
                <option value="Link Utili">Link Utili</option>
                <option value="Codici Accesso">Codici Accesso</option>
                <option value="Dati Personali">Dati Personali</option>
                <option value="Altro">Altro</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Testo da copiare *</label>
            <textarea
              required
              rows={3}
              placeholder="Contenuto testuale..."
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-slate-700 hover:bg-slate-200 rounded-lg text-xs font-semibold"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-bold text-xs shadow-xs"
            >
              Salva
            </button>
          </div>
        </form>
      )}

      {/* Snippets list: entire card clickable to copy */}
      <div className="space-y-2.5">
        {filteredSnippets.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200 font-medium">
            {searchQuery ? 'Nessun appunto corrispondente alla ricerca.' : 'Nessun appunto'}
          </div>
        ) : (
          filteredSnippets.map((snip) => {
            const isCopied = copiedId === snip.id;
            const meta = getCategoryMeta(snip.category);
            const sensitive = isSensitive(snip);
            const isRevealed = revealedIds.has(snip.id);
            const isExpanded = expandedIds.has(snip.id);
            const isLongText = snip.text.length > 90 || snip.text.includes('\n');

            // Mask text if sensitive and not revealed
            const displayText = sensitive && !isRevealed
              ? '••••••••••••••••'
              : snip.text;

            return (
              <div
                key={snip.id}
                role="button"
                tabIndex={0}
                onClick={() => handleCopy(snip.id, snip.text)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCopy(snip.id, snip.text);
                  }
                }}
                className={`bg-white border border-slate-200 ${meta.borderClass} border-l-4 rounded-xl p-3 cursor-pointer hover:border-blue-400 hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ease-out shadow-2xs select-none`}
                title="Tocca la card per copiare il testo"
              >
                {/* Header line: Category icon + Title + Action buttons */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="min-w-0 flex-1 flex items-center gap-1.5">
                    {meta.icon}
                    <span className="font-bold text-xs text-slate-900 min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
                      {snip.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {/* Sensitive Mask toggle if sensitive */}
                    {sensitive && (
                      <button
                        type="button"
                        onClick={(e) => toggleReveal(snip.id, e)}
                        className="p-1 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                        title={isRevealed ? 'Nascondi dato sensibile' : 'Rivela dato sensibile'}
                        aria-label={isRevealed ? 'Nascondi dato sensibile' : 'Rivela dato sensibile'}
                      >
                        {isRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      </button>
                    )}

                    {/* Quick copy indicator button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopy(snip.id, snip.text);
                      }}
                      aria-label={isCopied ? 'Copiato' : 'Copia negli appunti'}
                      title={isCopied ? 'Copiato!' : 'Copia negli appunti'}
                      className={`p-1.5 rounded-lg flex items-center justify-center transition-all ${
                        isCopied
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300'
                      }`}
                    >
                      {isCopied ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                    </button>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSnippet(snip.id);
                      }}
                      className="text-slate-600 hover:text-rose-700 p-1.5 rounded hover:bg-slate-100 transition-colors"
                      title="Elimina appunto"
                      aria-label="Elimina appunto"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Text preview container */}
                <div
                  className={`bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono text-slate-800 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed ${
                    !isExpanded ? 'line-clamp-3' : ''
                  }`}
                >
                  {displayText}
                </div>

                {/* Footer with Expand/Collapse toggle and copy prompt */}
                <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-500 font-medium">
                  <span>{isCopied ? '✓ Copiato!' : 'Tocca la card per copiare'}</span>

                  {isLongText && (!sensitive || isRevealed) && (
                    <button
                      type="button"
                      onClick={(e) => toggleExpand(snip.id, e)}
                      className="text-blue-700 hover:text-blue-900 font-bold inline-flex items-center gap-0.5 hover:underline"
                    >
                      <span>{isExpanded ? 'Riduci' : 'Espandi'}</span>
                      {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
