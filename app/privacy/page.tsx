import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, HardDrive, Globe, Trash2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Privacy Policy — NextTube',
  description:
    'How NextTube handles local-first browser storage, third-party YouTube embeds, SponsorBlock, and DeArrow requests.',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] px-4 py-8 sm:py-12">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-default)] pb-5">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold accent-text hover:underline mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to NextTube</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Privacy Policy</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Last updated: December 7, 2026 &bull; Applies to NextTube v2.6+
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <HardDrive className="w-4 h-4 accent-text" />
            <span>1. Local-First Storage (No NextTube Accounts or Tracking)</span>
          </h2>
          <p>
            NextTube does not require user registration, does not run advertising trackers or
            third-party analytics scripts, and does not store your personal viewing history on a
            NextTube database.
          </p>
          <p>
            Your subscriptions, custom playlists, playlist folders, Watch Later queue, liked videos,
            watch history, playback resume timestamps, local profiles, search history, and UI
            preferences are stored strictly on your own device using your browser&apos;s{' '}
            <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)] text-xs">IndexedDB</code>{' '}
            and{' '}
            <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)] text-xs">localStorage</code>.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Globe className="w-4 h-4 accent-text" />
            <span>2. Third-Party Services Contacted During Use</span>
          </h2>
          <p>
            To stream videos and enrich metadata, NextTube communicates with the following external
            services:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-[var(--text-primary)]">YouTube / Google Video Embeds:</strong>{' '}
              Videos are played via privacy-enhanced{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)] text-xs">
                youtube-nocookie.com
              </code>{' '}
              embeds (or standard{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)] text-xs">
                youtube.com
              </code>{' '}
              if you manually choose the fallback recovery option). Playback, thumbnails (
              <code className="px-1 py-0.5 rounded bg-[var(--bg-secondary)] text-xs">ytimg.com</code>
              ), and search metadata are subject to YouTube&apos;s own privacy policy.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">SponsorBlock (sponsor.ajay.app):</strong>{' '}
              When SponsorBlock is enabled, NextTube sends the active YouTube video ID via its server
              proxy to retrieve community-submitted skip segments.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">DeArrow (sponsor.ajay.app / dearrow-thumb.ajay.app):</strong>{' '}
              When DeArrow is enabled in Settings, NextTube queries community alternative titles and
              video frame thumbnails for displayed video IDs.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Microphone (Optional Voice Search):</strong>{' '}
              Microphone access is requested only when you explicitly open Voice Search and relies on
              your browser&apos;s built-in Web Speech API. NextTube never records or uploads audio.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Trash2 className="w-4 h-4 accent-text" />
            <span>3. Your Data Controls</span>
          </h2>
          <p>
            You retain full ownership of your local data at all times. Inside{' '}
            <strong className="text-[var(--text-primary)]">Library &rarr; Maintenance &amp; Backup</strong>{' '}
            or <strong className="text-[var(--text-primary)]">Settings &rarr; Backup &amp; Restore</strong>,
            you can export your entire local profile as JSON, inspect IndexedDB storage usage, prune
            cached metadata, clear watch/search history, or clear offline PWA caches.
          </p>
        </section>

        <div className="pt-6 border-t border-[var(--border-default)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <Link href="/terms" className="accent-text hover:underline font-semibold">
            Read Terms of Use &rarr;
          </Link>
          <a
            href="https://github.com/sannnproject/Next-Tube/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            Report a Privacy Issue
          </a>
        </div>
      </div>
    </div>
  );
}
