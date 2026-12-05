'use client';

import React, { useState } from 'react';
import { Copy, Check, MessageCircle, Send, Globe } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Dialog, useToast } from '@/components/common';

export const ShareModal: React.FC = () => {
  const { shareModalVideo, setShareModalVideo } = useApp();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  if (!shareModalVideo) return null;

  const videoUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(shareModalVideo.youtubeId)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(videoUrl);
      setCopied(true);
      showToast('Video link copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Could not copy link', 'error');
    }
  };

  const socialLinks = [
    {
      name: 'WhatsApp',
      icon: MessageCircle,
      color: 'bg-emerald-600 hover:bg-emerald-700',
      url: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareModalVideo.title + ' ' + videoUrl)}`,
    },
    {
      name: 'X (Twitter)',
      icon: Send,
      color: 'bg-neutral-900 dark:bg-neutral-700 hover:bg-neutral-800',
      url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareModalVideo.title)}&url=${encodeURIComponent(videoUrl)}`,
    },
    {
      name: 'Facebook',
      icon: Globe,
      color: 'bg-blue-600 hover:bg-blue-700',
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(videoUrl)}`,
    },
  ];

  return (
    <Dialog
      isOpen={Boolean(shareModalVideo)}
      onClose={() => setShareModalVideo(null)}
      title="Share Video"
      maxWidthClass="max-w-lg"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-center gap-3 p-2.5 bg-[var(--bg-secondary)] rounded-xl border border-[var(--border-default)]">
          <div className="w-16 h-10 rounded-lg overflow-hidden bg-black shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={shareModalVideo.thumbnailUrl}
              alt={shareModalVideo.title}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{shareModalVideo.title}</p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">{shareModalVideo.channelTitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {socialLinks.map((item) => (
            <a
              key={item.name}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex flex-col items-center justify-center p-3 rounded-xl text-white ${item.color} transition-colors text-xs font-medium gap-1.5`}
            >
              <item.icon className="w-5 h-5" />
              <span>{item.name}</span>
            </a>
          ))}
        </div>

        <div>
          <label
            htmlFor="share-video-url-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
          >
            Video Link
          </label>
          <div className="flex items-center gap-2 p-1.5 bg-[var(--bg-secondary)] rounded-xl border border-[var(--border-default)]">
            <input
              id="share-video-url-input"
              type="text"
              readOnly
              value={videoUrl}
              className="w-full px-2 py-1 bg-transparent text-xs text-[var(--text-primary)] focus:outline-none select-all"
            />
            <button
              id="share-copy-link-btn"
              type="button"
              onClick={handleCopyLink}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
                copied ? 'bg-emerald-600 text-white' : 'bg-[#FF0033] hover:bg-[#D9002B] text-white'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
};
