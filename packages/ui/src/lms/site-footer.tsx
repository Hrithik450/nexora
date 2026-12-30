import { useState } from 'react';
import { Globe } from 'lucide-react';
import { BrandLogo } from './brand-mark.js';
import type { InfoPageSlug } from './router.js';

interface FooterGroup {
  heading: string;
  links: string[];
}

const LANGUAGES = ['English', 'Español', 'Français', 'Deutsch', 'हिन्दी'] as const;

export interface SiteFooterProps {
  siteName?: string;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onSelectTopic?: (topic: string) => void;
  onOpenPage?: (slug: InfoPageSlug) => void;
}

export function SiteFooter({
  siteName = 'Nexora',
  onOpenLogin,
  onOpenRegister,
  onSelectTopic,
  onOpenPage,
}: SiteFooterProps) {
  const [languageIdx, setLanguageIdx] = useState(0);
  const [cookieMessage, setCookieMessage] = useState<string | null>(null);

  const corporateColumns: FooterGroup[] = [
    {
      heading: 'About',
      links: ['About us', 'Careers', 'Contact us', 'Blog', 'Investors'],
    },
    {
      heading: `Discover ${siteName}`,
      links: ['Get the app', `Teach on ${siteName}`, 'Plans and Pricing', 'Affiliate', 'Help and Support'],
    },
    {
      heading: `${siteName} for Business`,
      links: [`${siteName} Business`],
    },
    {
      heading: 'Legal & Accessibility',
      links: ['Accessibility statement', 'Privacy policy', 'Sitemap', 'Terms'],
    },
  ];

  const handleCorporateClick = (label: string) => {
    const lower = label.toLowerCase();
    if (onOpenPage) {
      if (lower.includes('terms')) return onOpenPage('terms');
      if (lower.includes('privacy')) return onOpenPage('privacy');
      if (lower.includes('accessibility')) return onOpenPage('accessibility');
      if (lower.includes('sitemap')) return onOpenPage('sitemap');
      if (lower.includes('about')) return onOpenPage('about');
      if (lower.includes('contact')) return onOpenPage('contact');
      if (lower.includes('help')) return onOpenPage('help');
      if (lower.includes('careers')) return onOpenPage('careers');
      if (lower.includes('blog')) return onOpenPage('blog');
      if (lower.includes('investors')) return onOpenPage('investors');
    }
    if (label.includes('Teach') || label.includes('Get the app')) {
      onOpenRegister();
      return;
    }
    if (label.includes('Business') || label.includes('Plans')) {
      document.getElementById('roles')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    onOpenLogin();
  };

  return (
    <footer aria-label="Site footer" className="bg-[#111116] text-white">
      {/* Corporate Columns + Copyright Utility Strip */}
      <div className="border-t border-[#3e4143] bg-[#111116]">
        <div className="mx-auto max-w-[1340px] px-4 py-10 sm:px-6">
          <nav aria-label="Footer corporate navigation" className="grid grid-cols-2 gap-8 md:grid-cols-4">
            {corporateColumns.map((col) => (
              <div key={col.heading} className="space-y-3">
                <h3 className="text-sm font-bold text-white">{col.heading}</h3>
                <ul className="space-y-2">
                  {col.links.map((label) => (
                    <li key={label}>
                      <button
                        type="button"
                        onClick={() => handleCorporateClick(label)}
                        className="text-left text-xs text-[#d1d7dc] transition hover:text-white hover:underline cursor-pointer"
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="border-t border-[#3e4143]">
          <div className="mx-auto flex max-w-[1340px] flex-col items-start justify-between gap-4 px-4 py-6 sm:flex-row sm:items-center sm:px-6">
            <div className="flex flex-wrap items-center gap-4">
              <a href="#" className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-white">
                <BrandLogo siteName={siteName} dark />
              </a>
              <span className="text-xs text-[#d1d7dc]">
                © {new Date().getFullYear()} {siteName}, Inc.
              </span>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-4 sm:w-auto sm:justify-end sm:gap-6">
              <button
                type="button"
                onClick={() =>
                  setCookieMessage((prev) =>
                    prev ? null : 'Strict session cookies enabled for protected media playback.',
                  )
                }
                className="text-xs text-[#d1d7dc] hover:text-white hover:underline cursor-pointer"
              >
                Cookie settings
              </button>

              <button
                type="button"
                onClick={() => setLanguageIdx((i) => (i + 1) % LANGUAGES.length)}
                className="inline-flex min-h-[40px] items-center gap-2 border border-white/70 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-white/10 cursor-pointer"
                aria-label={`Change language, current language ${LANGUAGES[languageIdx]}`}
              >
                <Globe className="h-4 w-4" />
                <span>{LANGUAGES[languageIdx]}</span>
              </button>
            </div>
          </div>
          {cookieMessage ? (
            <div className="mx-auto max-w-[1340px] px-4 pb-4 sm:px-6">
              <p className="text-xs text-[#c0c4fc]">{cookieMessage}</p>
            </div>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
