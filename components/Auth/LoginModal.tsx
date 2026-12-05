'use client';

import React, { useState, useEffect } from 'react';
import { ShieldCheck, Plus, Check, Trash2, RotateCcw, Edit3 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { LOCAL_AVATARS } from '@/context/ProfileContext';
import { Button, ChannelAvatar, Dialog, useToast } from '@/components/common';

export const LoginModal: React.FC = () => {
  const {
    isLoginModalOpen,
    setIsLoginModalOpen,
    user,
    profiles,
    createLocalProfile,
    updateLocalProfile,
    switchLocalProfile,
    deleteLocalProfile,
    resetLocalProfile,
  } = useApp();

  const { showToast } = useToast();
  const [mode, setMode] = useState<'manage' | 'create' | 'edit'>('manage');
  const [nameInput, setNameInput] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(LOCAL_AVATARS[0]);

  useEffect(() => {
    if (isLoginModalOpen) {
      setMode('manage');
      setNameInput(user?.name || '');
      setHandleInput(user?.handle || '');
      setSelectedAvatar(user?.avatar || LOCAL_AVATARS[0]);
    }
  }, [isLoginModalOpen, user]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    const created = createLocalProfile({
      name: nameInput.trim(),
      handle: handleInput.trim() || undefined,
      avatar: selectedAvatar,
    });
    if (created) {
      showToast(`Switched to local profile "${created.name}"`, 'success');
      setMode('manage');
      setIsLoginModalOpen(false);
    }
  };

  const handleEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    updateLocalProfile({
      name: nameInput.trim(),
      handle: handleInput.trim() || undefined,
      avatar: selectedAvatar,
    });
    showToast('Local profile updated', 'success');
    setMode('manage');
  };

  return (
    <Dialog
      isOpen={isLoginModalOpen}
      onClose={() => setIsLoginModalOpen(false)}
      title={
        mode === 'create'
          ? 'Create Local Profile'
          : mode === 'edit'
          ? 'Edit Local Profile'
          : 'Local Profiles'
      }
      description="Stored only on this browser and device. No server account or password required."
      maxWidthClass="max-w-md"
    >
      <div className="p-5 space-y-4">
        {mode === 'manage' && (
          <>
            <div className="space-y-2">
              {profiles.map((p) => {
                const isActive = user?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-[var(--accent-soft)] border-[#FF0033]/40'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-default)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        switchLocalProfile(p.id);
                        showToast(`Active profile: ${p.name}`, 'info');
                        setIsLoginModalOpen(false);
                      }}
                      className="flex-1 flex items-center gap-3 text-left min-w-0 cursor-pointer"
                    >
                      <ChannelAvatar src={p.avatar} name={p.name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">{p.name}</p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">{p.handle}</p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF0033] text-white">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      )}
                      {isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setNameInput(p.name);
                            setHandleInput(p.handle);
                            setSelectedAvatar(p.avatar);
                            setMode('edit');
                          }}
                          aria-label={`Edit ${p.name}`}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteLocalProfile(p.id)}
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setNameInput('');
                  setHandleInput('');
                  setSelectedAvatar(LOCAL_AVATARS[0]);
                  setMode('create');
                }}
              >
                <Plus className="w-4 h-4" />
                <span>New Profile</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  resetLocalProfile();
                  showToast('Local profile reset to default', 'info');
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </Button>
            </div>
          </>
        )}

        {(mode === 'create' || mode === 'edit') && (
          <form onSubmit={mode === 'create' ? handleCreate : handleEdit} className="space-y-4">
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                Select Local Avatar
              </span>
              <div className="flex items-center gap-2.5 overflow-x-auto py-1">
                {LOCAL_AVATARS.map((img) => (
                  <button
                    key={img}
                    type="button"
                    onClick={() => setSelectedAvatar(img)}
                    aria-label="Select avatar"
                    aria-pressed={selectedAvatar === img}
                    className={`w-10 h-10 rounded-full overflow-hidden shrink-0 border-2 transition-transform cursor-pointer ${
                      selectedAvatar === img
                        ? 'border-[#FF0033] scale-105'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img} alt="Profile avatar option" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="local-profile-name-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
              >
                Display Name
              </label>
              <input
                id="local-profile-name-input"
                type="text"
                required
                maxLength={60}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Alex Rivera"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--focus-ring)]"
              />
            </div>

            <div>
              <label
                htmlFor="local-profile-handle-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
              >
                Handle (optional)
              </label>
              <input
                id="local-profile-handle-input"
                type="text"
                maxLength={40}
                value={handleInput}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="@alex_viewer"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--focus-ring)]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setMode('manage')}>
                Back
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={!nameInput.trim()}>
                {mode === 'create' ? 'Create Profile' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}

        <div className="pt-3 border-t border-[var(--border-default)] flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>Local-only profile. Use Settings &rarr; Privacy to export or transfer data manually.</span>
        </div>
      </div>
    </Dialog>
  );
};
