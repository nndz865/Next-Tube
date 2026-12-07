import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Terms of Use — NextTube',
  description: 'Terms of Use, third-party content disclaimer, and open-source licensing for NextTube.',
};

export default function TermsPage() {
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
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Terms of Use</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Last updated: December 7, 2026 &bull; Apache-2.0 Open Source Project
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        <section className="space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">1. Independent Client</h2>
          <p>
            NextTube is an independent, open-source web video client built with Next.js. NextTube is
            not affiliated with, endorsed by, or sponsored by YouTube or Google LLC. All trademarks,
            channel logos, and video content remain the property of their respective creators and
            rights holders.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">2. Third-Party Content &amp; Availability</h2>
          <p>
            NextTube does not host, upload, or redistribute YouTube video streams. Playback occurs
            through official YouTube embedded players, and availability depends on YouTube&apos;s
            services, regional restrictions, and each creator&apos;s embedding settings.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">3. Local Data Responsibility</h2>
          <p>
            Because NextTube stores playlists, subscriptions, and preferences locally in your
            browser, clearing browser site data will erase your local library unless you export a
            backup file first via Settings or Library Maintenance.
          </p>
        </section>

        <section className="space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">4. Warranty Disclaimer &amp; License</h2>
          <p>
            NextTube is provided &ldquo;as is&rdquo;, without warranty of any kind, under the{' '}
            <strong className="text-[var(--text-primary)]">Apache License 2.0</strong>. Source code
            and issue tracking are publicly available on GitHub.
          </p>
        </section>

        <div className="pt-6 border-t border-[var(--border-default)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <Link href="/privacy" className="accent-text hover:underline font-semibold">
            Read Privacy Policy &rarr;
          </Link>
          <a
            href="https://github.com/sannnproject/Next-Tube/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            GitHub Issue Tracker
          </a>
        </div>
      </div>
    </div>
  );
}
