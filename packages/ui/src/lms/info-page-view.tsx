import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/button.js';
import { BrandLogo } from './brand-mark.js';
import type { InfoPageSlug } from './router.js';
import { SiteFooter } from './site-footer.js';

export interface InfoPageViewProps {
  slug: InfoPageSlug;
  siteName?: string;
  isAuthenticated?: boolean;
  onBackHome: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenDashboard?: () => void;
  onOpenPage: (slug: InfoPageSlug) => void;
}

interface PageSection {
  heading: string;
  body: string[];
}

interface PageContent {
  eyebrow: string;
  title: string;
  updatedAt?: string;
  summary: string;
  sections: PageSection[];
}

function getPageContent(slug: InfoPageSlug, siteName: string): PageContent {
  switch (slug) {
    case 'terms':
      return {
        eyebrow: 'Legal',
        title: 'Terms of Use',
        updatedAt: 'Effective December 2026',
        summary: `These Terms of Use govern your access to and use of ${siteName} courses, video lectures, study resources, and related services.`,
        sections: [
          {
            heading: '1. Accounts & Access',
            body: [
              `You are responsible for keeping your ${siteName} account credentials confidential and for all activity under your account.`,
              'Course access is granted strictly to the enrolled learner or authorized instructor/administrator assigned to that course.',
            ],
          },
          {
            heading: '2. Intellectual Property & Content Protection',
            body: [
              `All video lectures, course thumbnails, PDFs, and study materials hosted on ${siteName} remain the intellectual property of their respective instructors or ${siteName}.`,
              'Video lectures are licensed for streaming inside the platform only. Recording, redistributing, scraping, or attempting to bypass stream protections is strictly prohibited.',
              'Downloadable study resources may be saved solely for your personal educational use.',
            ],
          },
          {
            heading: '3. Acceptable Use',
            body: [
              'You agree not to share your session tokens, automate bulk requests, upload malicious files, or disrupt platform availability for other learners.',
              'We reserve the right to suspend or deactivate accounts that violate these terms.',
            ],
          },
        ],
      };

    case 'privacy':
      return {
        eyebrow: 'Legal',
        title: 'Privacy Policy',
        updatedAt: 'Last updated December 2026',
        summary: `This Privacy Policy explains what information ${siteName} collects, how we use it to deliver courses and protect your account, and your choices.`,
        sections: [
          {
            heading: '1. Information We Collect',
            body: [
              'Account details: your name, email address, role, and profile avatar (when using Google Sign-In).',
              'Learning activity: course enrollments, lecture completion progress, playback position, and course reviews you submit.',
              'Security metadata: active session records and client user-agent hashes used solely to protect authenticated video streams.',
            ],
          },
          {
            heading: '2. How We Use Information',
            body: [
              'We use your information to authenticate your session, deliver enrolled courses, remember your lecture progress, and support instructors and administrators managing courses.',
              'We do not sell your personal information to third parties.',
            ],
          },
          {
            heading: '3. Storage & Retention',
            body: [
              'Course media and attachments are stored securely using content-addressed object storage. Session tokens expire automatically and can be terminated immediately on logout.',
              'You may update your display name anytime from your Profile page or contact your administrator to deactivate your account.',
            ],
          },
        ],
      };

    case 'accessibility':
      return {
        eyebrow: 'Legal & Accessibility',
        title: 'Accessibility Statement',
        updatedAt: 'Last updated December 2026',
        summary: `${siteName} is committed to making online learning accessible to everyone across desktop and mobile devices.`,
        sections: [
          {
            heading: 'Our Standards',
            body: [
              'We design keyboard-navigable controls, semantic landmarks, clear focus indicators, and high-contrast typography across our course catalog, dashboards, and lesson player.',
            ],
          },
          {
            heading: 'Feedback & Assistance',
            body: [
              'If you encounter any accessibility barriers while using the platform, please reach out through our Contact Us page so we can assist you promptly.',
            ],
          },
        ],
      };

    case 'sitemap':
      return {
        eyebrow: 'Navigation',
        title: 'Sitemap',
        summary: `Quick directory of public and account pages available on ${siteName}.`,
        sections: [
          {
            heading: 'Learning & Catalog',
            body: [
              'Home (/) — Featured courses, categories, and quick search.',
              'Course Search (/search) — Filter courses by category, level, language, and sort order.',
              'Log in (/login) & Sign up (/signup) — Access your student, instructor, or admin workspace.',
            ],
          },
          {
            heading: 'Company & Legal',
            body: [
              'Terms of Use (/terms), Privacy Policy (/privacy), Accessibility Statement (/accessibility).',
              'About Us (/about), Help & Support (/help), Contact Us (/contact), Careers (/careers), Blog (/blog), Investors (/investors).',
            ],
          },
        ],
      };

    case 'about':
      return {
        eyebrow: 'Company',
        title: `About ${siteName}`,
        summary: `${siteName} is a focused learning management platform built for structured video courses, curated study resources, and protected delivery.`,
        sections: [
          {
            heading: 'Our Mission',
            body: [
              'We help instructors publish organized, multi-section courses and give learners a distraction-free workspace to watch lectures, download study guides, and track progress.',
            ],
          },
          {
            heading: 'Built for Every Role',
            body: [
              'Students get a clean Udemy-inspired learning player with automatic progress tracking. Instructors manage curriculum and learners effortlessly. Administrators oversee the entire organization.',
            ],
          },
        ],
      };

    case 'contact':
      return {
        eyebrow: 'Support',
        title: 'Contact Us',
        summary: `Need help with your ${siteName} account, course enrollment, or technical questions?`,
        sections: [
          {
            heading: 'Learner & Instructor Support',
            body: [
              'For enrollment changes, password resets, or course access issues, contact your organization administrator or email support@nexora.edu.',
            ],
          },
          {
            heading: 'Security & Privacy Inquiries',
            body: [
              'To report a security issue or request account data assistance, reach out to security@nexora.edu.',
            ],
          },
        ],
      };

    case 'help':
      return {
        eyebrow: 'Support',
        title: 'Help & Support',
        summary: `Answers to common questions about watching lectures, downloading resources, and managing courses on ${siteName}.`,
        sections: [
          {
            heading: 'Watching Lectures & Progress',
            body: [
              'Lectures automatically mark as completed once you reach 90% of the video or finish watching, and you can also toggle any lecture checkbox manually in the Course content sidebar.',
            ],
          },
          {
            heading: 'Downloading Study Resources',
            body: [
              'Open any lecture in the Lesson Player and switch to the Resources tab below the video to download attached PDFs, slides, and notes.',
            ],
          },
        ],
      };

    case 'careers':
      return {
        eyebrow: 'Company',
        title: `Careers at ${siteName}`,
        summary: `Join our team building fast, secure, and accessible learning tools for modern teams and educators.`,
        sections: [
          {
            heading: 'Why Work With Us',
            body: [
              'We value craftsmanship, clear thinking, and product focus across engineering, design, and developer education.',
              'Reach out via Contact Us if you would like to share your portfolio or inquire about upcoming openings.',
            ],
          },
        ],
      };

    case 'blog':
      return {
        eyebrow: 'Resources',
        title: `${siteName} Blog`,
        summary: `Updates on platform features, course design best practices, and engineering notes.`,
        sections: [
          {
            heading: 'Latest Highlights',
            body: [
              'Encrypted HLS Streaming — Fast, low-latency segmented video playback with per-session authorization.',
              'Udemy-Style Learning Workspace — Dedicated lesson player with smooth Up Next transitions and per-lecture resources.',
            ],
          },
        ],
      };

    case 'investors':
      return {
        eyebrow: 'Company',
        title: 'Investor Relations',
        summary: `Overview of ${siteName}'s platform focus and enterprise learning capabilities.`,
        sections: [
          {
            heading: 'Platform Overview',
            body: [
              `${siteName} provides organizations and educators with an end-to-end learning platform combining role-based access control, content-addressed media storage, and high-throughput analytics.`,
            ],
          },
        ],
      };
  }
}

export function InfoPageView({
  slug,
  siteName = 'Nexora',
  isAuthenticated = false,
  onBackHome,
  onOpenLogin,
  onOpenRegister,
  onOpenDashboard,
  onOpenPage,
}: InfoPageViewProps) {
  const content = getPageContent(slug, siteName);

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1c1d1f]">
      <header className="sticky top-0 z-30 border-b border-[#d1d7dc] bg-white">
        <div className="mx-auto flex max-w-[1340px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <button type="button" onClick={onBackHome} className="inline-flex items-center cursor-pointer">
              <BrandLogo siteName={siteName} />
            </button>
          </div>
          {isAuthenticated ? (
            slug === 'terms' || slug === 'privacy' || !onOpenDashboard ? null : (
              <div className="flex items-center gap-2.5">
                <Button size="sm" onClick={onOpenDashboard}>
                  Dashboard
                </Button>
              </div>
            )
          ) : (
            <div className="flex items-center gap-2.5">
              <Button size="sm" variant="secondary" onClick={onOpenLogin}>
                Log in
              </Button>
              <Button size="sm" onClick={onOpenRegister}>
                Sign up
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        <div className="space-y-2 border-b border-[#eaecf0] pb-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3df5] underline-offset-4 hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </button>
          <p className="pt-2 text-xs font-bold uppercase tracking-[0.14em] text-[#6d28d2]">
            {content.eyebrow}
          </p>
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-3xl">
            {content.title}
          </h1>
          {content.updatedAt ? (
            <p className="text-xs text-[#667085]">{content.updatedAt}</p>
          ) : null}
          <p className="pt-1 text-sm leading-relaxed text-[#475467]">{content.summary}</p>
        </div>

        <div className="space-y-6">
          {content.sections.map((section) => (
            <section key={section.heading} className="space-y-2">
              <h2 className="text-base font-bold text-[#101828]">{section.heading}</h2>
              {section.body.map((para) => (
                <p key={para} className="text-sm leading-relaxed text-[#475467]">
                  {para}
                </p>
              ))}
            </section>
          ))}
        </div>
      </main>

      <SiteFooter
        siteName={siteName}
        onOpenLogin={onOpenLogin}
        onOpenRegister={onOpenRegister}
        onOpenPage={onOpenPage}
      />
    </div>
  );
}
