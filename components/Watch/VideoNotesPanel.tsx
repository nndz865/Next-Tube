'use client';

import React, { useState, useEffect } from 'react';
import {
  StickyNote,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Download,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import {
  createVideoNote,
  exportNotesToMarkdown,
  formatNoteTimestamp,
  loadNotesForVideo,
  saveNotesForVideo,
  VideoNote,
} from '@/lib/video-notes';

interface VideoNotesPanelProps {
  videoId: string;
  youtubeId: string;
  videoTitle: string;
  currentTime: number;
  getLiveTime: () => number;
  onSeek: (seconds: number) => void;
}

export const VideoNotesPanel: React.FC<VideoNotesPanelProps> = ({
  videoId,
  youtubeId,
  videoTitle,
  currentTime,
  getLiveTime,
  onSeek,
}) => {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [notes, setNotes] = useState<VideoNote[]>([]);
  const [draftText, setDraftText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  // Load persisted local notes for this video from IndexedDB
  useEffect(() => {
    let cancelled = false;
    loadNotesForVideo(videoId)
      .then((loaded) => {
        if (!cancelled) setNotes(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const liveTs = Math.max(0, Math.floor(getLiveTime() || currentTime || 0));
    const created = createVideoNote(videoId, liveTs, trimmed);
    const updated = await saveNotesForVideo(videoId, [...notes, created]);
    setNotes(updated);
    setDraftText('');
  };

  const handleDeleteNote = async (noteId: string) => {
    const updated = await saveNotesForVideo(
      videoId,
      notes.filter((n) => n.id !== noteId)
    );
    setNotes(updated);
    if (editingId === noteId) {
      setEditingId(null);
      setEditingText('');
    }
  };

  const handleStartEdit = (note: VideoNote) => {
    setEditingId(note.id);
    setEditingText(note.text);
  };

  const handleSaveEdit = async (noteId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    const updated = await saveNotesForVideo(
      videoId,
      notes.map((n) =>
        n.id === noteId ? { ...n, text: trimmed, updatedAt: Date.now() } : n
      )
    );
    setNotes(updated);
    setEditingId(null);
    setEditingText('');
  };

  const handleExportMarkdown = () => {
    if (notes.length === 0) return;
    const md = exportNotesToMarkdown(videoTitle, youtubeId, notes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = (videoTitle || youtubeId || 'video')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    a.download = `nexttube-notes-${safeSlug || 'video'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const displayCurrentTime = formatNoteTimestamp(currentTime);

  return (
    <div className="mt-3 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] overflow-hidden">
      <button
        id="watch-notes-toggle-btn"
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <StickyNote className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white truncate">
            {t('notes.title')}
          </span>
          {notes.length > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full accent-soft-bg accent-text">
              {t('notes.count', { count: notes.length })}
            </span>
          )}
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-gray-500 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-2 border-t border-[var(--border-default)] space-y-3">
          {/* Add Note Form */}
          <form onSubmit={handleAddNote} className="flex flex-col sm:flex-row gap-2">
            <input
              id="watch-note-input"
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={t('notes.placeholder')}
              maxLength={500}
              className="flex-1 px-3 py-2 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              id="watch-note-submit-btn"
              type="submit"
              disabled={!draftText.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0 tabular-nums"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('notes.addAt', { time: displayCurrentTime })}</span>
            </button>
          </form>

          {/* Notes List */}
          {notes.length === 0 ? (
            <p className="text-xs text-gray-500 dark:text-gray-400 py-3 text-center">
              {t('notes.empty')}
            </p>
          ) : (
            <>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {notes.map((note) => {
                  const isEditing = editingId === note.id;
                  return (
                    <div
                      key={note.id}
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] flex items-start gap-2.5 group"
                    >
                      <button
                        type="button"
                        onClick={() => onSeek(note.timestamp)}
                        className="px-2 py-0.5 rounded-md accent-soft-bg accent-text font-mono text-[11px] font-bold tabular-nums shrink-0 hover:opacity-80 cursor-pointer mt-0.5"
                      >
                        {formatNoteTimestamp(note.timestamp)}
                      </button>

                      <div className="flex-1 min-w-0">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveEdit(note.id);
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs rounded-lg bg-[var(--bg-secondary)] border border-[var(--accent)] text-gray-900 dark:text-white focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(note.id)}
                              aria-label={t('notes.save')}
                              className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label={t('notes.cancel')}
                              className="p-1 rounded-lg bg-gray-200 dark:bg-[#333] text-gray-700 dark:text-gray-200 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed break-words">
                            {note.text}
                          </p>
                        )}
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(note)}
                            aria-label={t('notes.edit')}
                            className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(note.id)}
                            aria-label={t('notes.delete')}
                            className="p-1 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  id="watch-notes-export-btn"
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-xs font-semibold text-gray-800 dark:text-gray-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 accent-text" />
                  <span>{t('notes.exportMd')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
