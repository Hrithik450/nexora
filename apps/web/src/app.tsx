import { LmsAppShell } from '@lms/ui';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '';

export function App() {
  return <LmsAppShell apiBaseUrl={apiBaseUrl} />;
}
