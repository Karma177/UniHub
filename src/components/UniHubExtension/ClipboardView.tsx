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
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState('Template Email');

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
    <div className="space-y-3 font-sans pt-1">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <Bookmark size={16} className="text-blue-600 shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Clipboard Universitaria ({snippets.length})
          </h2>
        </div>

        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-2.5 py-1 rounded-lg border border-blue-200 flex items-center gap-1 transition-colors"
        >
          <Plus size={14} /> Aggiungi
        </button>
      </div>

      <p className="text-xs text-slate-600 leading-normal px-1 font-medium">
        Copia istantaneamente messaggi precompilati, codici corso, matricola e link di aula con un solo clic.
      </p>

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
              className="px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-semibold"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-xs"
            >
              Salva Appunto
            </button>
          </div>
        </form>
      )}

      {/* Snippets list */}
      <div className="space-y-2.5">
        {snippets.map((snip) => {
          const isCopied = copiedId === snip.id;
          return (
            <div
              key={snip.id}
              className="bg-white border border-slate-200 rounded-xl p-3 hover:border-blue-300 transition-all shadow-2xs group"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="font-bold text-xs text-slate-900">{snip.label}</div>
                  {snip.category && (
                    <span className="text-xs text-slate-600 uppercase tracking-wider font-bold">
                      {snip.category}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleCopy(snip.id, snip.text)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                      isCopied
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check size={13} /> Copiato!
                      </>
                    ) : (
                      <>
                        <Copy size={13} /> Copia
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteSnippet(snip.id)}
                    className="text-slate-500 hover:text-rose-600 p-1 rounded hover:bg-slate-100 transition-colors"
                    title="Elimina appunto"
                    aria-label="Elimina appunto"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Text Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs font-mono text-slate-800 whitespace-pre-wrap line-clamp-3 leading-relaxed">
                {snip.text}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
