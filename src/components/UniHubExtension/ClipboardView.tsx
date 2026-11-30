import React, { useState } from 'react';
import { ClipboardSnippet } from '../../types';
import { Copy, Check, Plus, Trash2, Bookmark } from 'lucide-react';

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
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState('Template Email');

  const filteredSnippets = snippets.filter(
    s => filterCategory === 'all' || s.category === filterCategory
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (onCopySuccessToast) onCopySuccessToast(text);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // fallback
      const textArea = document.createElement('textarea');
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    }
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
      {/* Compact Header with Category Filter & Add Button */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5">
          <Bookmark size={15} className="text-blue-700 shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Clipboard
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filtra appunti per categoria"
            title="Filtra appunti per categoria"
            className="text-xs bg-white border border-slate-300 rounded-lg px-2 py-1 text-slate-800 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option value="all">Tutte</option>
            <option value="Template Email">Template Email</option>
            <option value="Link Utili">Link Utili</option>
            <option value="Codici Accesso">Codici Accesso</option>
            <option value="Dati Personali">Dati Personali</option>
            <option value="Altro">Altro</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            aria-label="Aggiungi appunto"
            title="Aggiungi appunto"
            className="bg-blue-700 hover:bg-blue-800 text-white p-1.5 rounded-lg flex items-center justify-center transition-colors shadow-xs"
          >
            <Plus size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Add new snippet form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="bg-slate-50 border border-slate-300 rounded-xl p-3.5 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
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

      {/* Snippets list */}
      <div className="space-y-2.5">
        {filteredSnippets.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200 font-medium">
            Nessun appunto
          </div>
        ) : (
          filteredSnippets.map((snip) => {
            const isCopied = copiedId === snip.id;
            return (
              <div
                key={snip.id}
                className="bg-white border border-slate-200 border-l-4 border-l-blue-600 rounded-xl p-2.5 hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ease-out shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs text-slate-900 break-words leading-snug">{snip.label}</div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(snip.id, snip.text)}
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

                    <button
                      type="button"
                      onClick={() => onDeleteSnippet(snip.id)}
                      className="text-slate-600 hover:text-rose-700 p-1.5 rounded hover:bg-slate-100 transition-colors"
                      title="Elimina appunto"
                      aria-label="Elimina appunto"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Text Preview */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-mono text-slate-800 whitespace-pre-wrap line-clamp-3 leading-relaxed">
                  {snip.text}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
