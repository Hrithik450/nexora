import { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, X } from 'lucide-react';
import { Button } from '../components/button.js';
import { toast } from '../components/toast.js';

const CONSENT_STORAGE_KEY = 'nexora_cookie_consent_v1';

interface CookiePreferences {
  essential: true;
  preferences: boolean;
  analytics: boolean;
  updatedAt: string;
}

function readStoredConsent(): CookiePreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    return {
      essential: true,
      preferences: Boolean(parsed.preferences),
      analytics: Boolean(parsed.analytics),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function saveConsent(prefs: Omit<CookiePreferences, 'essential' | 'updatedAt'>) {
  if (typeof window === 'undefined') return;
  const payload: CookiePreferences = {
    essential: true,
    preferences: prefs.preferences,
    analytics: prefs.analytics,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export interface CookieConsentProps {
  settingsOpen: boolean;
  onCloseSettings: () => void;
  onOpenSettings: () => void;
}

export function CookieConsent({
  settingsOpen,
  onCloseSettings,
  onOpenSettings,
}: CookieConsentProps) {
  const [bannerVisible, setBannerVisible] = useState(false);
  const [preferencesEnabled, setPreferencesEnabled] = useState(true);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);

  useEffect(() => {
    const existing = readStoredConsent();
    if (!existing) {
      setBannerVisible(true);
      return;
    }
    setPreferencesEnabled(existing.preferences);
    setAnalyticsEnabled(existing.analytics);
  }, []);

  const handleAcceptAll = () => {
    setPreferencesEnabled(true);
    setAnalyticsEnabled(true);
    saveConsent({ preferences: true, analytics: true });
    setBannerVisible(false);
    onCloseSettings();
    toast.success('Cookie preferences saved');
  };

  const handleEssentialOnly = () => {
    setPreferencesEnabled(false);
    setAnalyticsEnabled(false);
    saveConsent({ preferences: false, analytics: false });
    setBannerVisible(false);
    onCloseSettings();
    toast.success('Essential cookies enabled');
  };

  const handleSaveCustom = () => {
    saveConsent({ preferences: preferencesEnabled, analytics: analyticsEnabled });
    setBannerVisible(false);
    onCloseSettings();
    toast.success('Cookie preferences saved');
  };

  return (
    <>
      {bannerVisible && !settingsOpen ? (
        <div
          role="dialog"
          aria-label="Cookie consent"
          className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-[12px] border border-[#d1d7dc] bg-white p-4 text-[#1c1d1f] shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#f3e8ff] text-[#6d28d2]">
              <Cookie className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-sm font-bold text-[#1c1d1f]">We value your privacy</h3>
              <p className="text-xs leading-relaxed text-[#6a6f73]">
                Essential cookies keep your learning session and protected playback working. Optional cookies help remember your preferences.
              </p>
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap items-end justify-between gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="pb-0.5 text-xs font-semibold leading-none text-[#6a6f73] underline-offset-2 hover:text-[#1c1d1f] hover:underline cursor-pointer"
            >
              Customize
            </button>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={handleEssentialOnly}>
                Essential only
              </Button>
              <Button size="sm" onClick={handleAcceptAll}>
                Accept all
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {settingsOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cookie settings"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={onCloseSettings}
        >
          <div
            className="w-full max-w-md rounded-[12px] border border-[#d1d7dc] bg-white p-5 text-[#1c1d1f] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eaecf0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#f3e8ff] text-[#6d28d2]">
                  <Cookie className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#1c1d1f]">Cookie Settings</h3>
                  <p className="text-xs text-[#6a6f73]">Manage how Nexora uses cookies.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseSettings}
                aria-label="Close cookie settings"
                className="rounded-[6px] p-1 text-[#6a6f73] transition hover:bg-[#f2f4f7] hover:text-[#1c1d1f] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="my-4 space-y-3">
              <div className="flex items-start justify-between gap-3 rounded-[8px] border border-[#eaecf0] bg-[#f9fafb] p-3">
                <div className="space-y-0.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#1c1d1f]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#15803d]" />
                    Strictly Necessary Cookies
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#6a6f73]">
                    Required for authentication, session security, and protected video streaming.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#ecfdf3] px-2 py-0.5 text-[11px] font-semibold text-[#027a48]">
                  Always on
                </span>
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[8px] border border-[#eaecf0] p-3 transition hover:bg-[#f9fafb]">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#1c1d1f]">Preference Cookies</p>
                  <p className="text-[11px] leading-relaxed text-[#6a6f73]">
                    Remember your theme, player speed, and course filter selections.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferencesEnabled}
                  onChange={(e) => setPreferencesEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#6d28d2] cursor-pointer"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[8px] border border-[#eaecf0] p-3 transition hover:bg-[#f9fafb]">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#1c1d1f]">Analytics Cookies</p>
                  <p className="text-[11px] leading-relaxed text-[#6a6f73]">
                    Help us understand course engagement and improve platform performance.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#6d28d2] cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#eaecf0] pt-3">
              <Button size="sm" variant="secondary" onClick={handleSaveCustom}>
                Save preferences
              </Button>
              <Button size="sm" onClick={handleAcceptAll}>
                Accept all
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
