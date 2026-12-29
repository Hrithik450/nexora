import { useState } from 'react';
import { Globe } from 'lucide-react';
import { BrandLogo } from './brand-mark.js';
import type { InfoPageSlug } from './router.js';

interface FooterGroup {
  heading: string;
  links: string[];
}

const SKILL_GROUPS: FooterGroup[] = [
  {
    heading: 'In-demand Careers',
    links: [
      'Data Scientist',
      'Full Stack Web Developer',
      'Cloud Engineer',
      'Project Manager',
      'Game Developer',
      'All Career Accelerators',
    ],
  },
  {
    heading: 'Web Development',
    links: ['Web Development', 'JavaScript', 'React JS', 'Angular', 'Java'],
  },
  {
    heading: 'IT Certifications',
    links: [
      'Amazon AWS',
      'AWS Certified Cloud Practitioner',
      'AZ-900: Microsoft Azure Fundamentals',
      'AWS Certified Solutions Architect',
      'Kubernetes',
    ],
  },
  {
    heading: 'Leadership',
    links: [
      'Leadership',
      'Management Skills',
      'Project Management',
      'Personal Productivity',
      'Emotional Intelligence',
    ],
  },
  {
    heading: 'Certifications by Skill',
    links: [
      'Cybersecurity Certification',
      'Project Management Certification',
      'Cloud Certification',
      'Data Analytics Certification',
      'HR Management Certification',
      'See all Certifications',
    ],
  },
  {
    heading: 'Data Science',
    links: ['Data Science', 'Python', 'Machine Learning', 'Generative AI', 'Deep Learning'],
  },
  {
    heading: 'Communication',
    links: [
      'Communication Skills',
      'Presentation Skills',
      'Public Speaking',
      'Writing',
      'PowerPoint',
    ],
  },
  {
    heading: 'Business Analytics & Intelligence',
    links: [
      'Microsoft Excel',
      'SQL',
      'Microsoft Power BI',
      'Data Analysis',
      'Business Analysis',
    ],
  },
];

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

  const handleSkillClick = (label: string) => {
    if (onSelectTopic) {
      onSelectTopic(label);
    } else {
      onOpenLogin();
    }
  };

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
    <footer aria-label="Site footer" className="bg-[#1c1d1f] text-white">
      {/* Top Partner / Enterprise Bar */}
      <div className="border-b border-[#3e4143]">
        <div className="mx-auto flex max-w-[1340px] flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <p className="text-base font-bold text-white sm:text-lg">
            Top companies choose{' '}
            <button
              type="button"
              onClick={() => document.getElementById('roles')?.scrollIntoView({ behavior: 'smooth' })}
              className="text-[#c0c4fc] hover:underline cursor-pointer"
            >
              {siteName} Business
            </button>{' '}
            to build in-demand career skills.
          </p>

          <div
            aria-label="Partner organizations"
            className="flex flex-wrap items-center gap-6 text-sm font-bold tracking-wide text-[#d1d7dc]/80"
          >
            <span className="tracking-tight text-base">Nasdaq</span>
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#d1d7dc]/70 text-[11px] font-extrabold">
              VW
            </span>
            <span className="tracking-tight text-base">NetApp</span>
            <span className="tracking-tight text-base">eventbrite</span>
          </div>
        </div>
      </div>

      {/* Skills & Certifications Multi-Column Directory */}
      <div className="mx-auto max-w-[1340px] px-4 py-10 sm:px-6">
        <h2 className="mb-6 text-lg font-bold tracking-[-0.01em] text-white">
          Explore top skills and certifications
        </h2>

        <div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {SKILL_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-3">
              <h3 className="text-sm font-bold text-white">{group.heading}</h3>
              <ul className="space-y-1.5">
                {group.links.map((label) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => handleSkillClick(label)}
                      className="text-left text-xs leading-relaxed text-[#d1d7dc] transition hover:text-white hover:underline cursor-pointer"
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Lower Corporate Columns + Copyright Utility Strip */}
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
