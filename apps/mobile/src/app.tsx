import { useEffect } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { LmsAppShell, useTheme } from '@lms/ui';

const configuredApiUrl = import.meta.env.VITE_MOBILE_API_URL ?? import.meta.env.VITE_API_URL;
const apiBaseUrl =
  Capacitor.isNativePlatform() && (!configuredApiUrl || configuredApiUrl.includes('localhost'))
    ? 'http://192.168.1.4:3001'
    : (configuredApiUrl ?? 'http://192.168.1.4:3001');

const configuredWebUrl = import.meta.env.VITE_MOBILE_WEB_URL ?? import.meta.env.VITE_WEB_URL;
const webAppUrl =
  Capacitor.isNativePlatform() && (!configuredWebUrl || configuredWebUrl.includes('localhost'))
    ? 'http://192.168.1.4:5173'
    : (configuredWebUrl ?? 'http://192.168.1.4:5173');

export function App() {
  const { theme } = useTheme();
  const isNative = Capacitor.isNativePlatform();

  useEffect(() => {
    if (!isNative) return;
    const isDark = theme === 'dark';
    void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined);
    void StatusBar.setBackgroundColor({ color: isDark ? '#0b0914' : '#ffffff' }).catch(() => undefined);
    void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => undefined);
  }, [isNative, theme]);

  useEffect(() => {
    if (!isNative) return;
    const backListenerPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void CapacitorApp.minimizeApp();
      }
    });
    return () => {
      void backListenerPromise.then((handle) => handle.remove());
    };
  }, [isNative]);

  useEffect(() => {
    if (!isNative) return;
    const listenerPromise = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'com.lms.mobile:' || parsed.host !== 'auth') return;
        void Browser.close().catch(() => undefined);

        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
        const oauthToken = hashParams.get('auth_token');
        const oauthError = parsed.searchParams.get('auth_error');

        if (oauthToken) {
          localStorage.setItem('lms_access_token', oauthToken);
          window.location.replace('/');
          return;
        }
        if (oauthError) {
          window.location.replace(`/?auth_error=${encodeURIComponent(oauthError)}`);
        }
      } catch {
        // ignore malformed deep-link URL
      }
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [isNative]);

  return (
    <LmsAppShell
      apiBaseUrl={apiBaseUrl}
      webAppUrl={webAppUrl}
      googleReturnTo={isNative ? 'com.lms.mobile://auth' : undefined}
      onOpenExternalAuth={
        isNative
          ? (url) => {
              void Browser.open({ url });
            }
          : undefined
      }
    />
  );
}
