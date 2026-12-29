import { LmsClient } from '@lms/sdk';

// In native Capacitor builds, set VITE_API_URL to your deployed server URL
const baseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export const api = new LmsClient({
  baseUrl,
  getToken: () => localStorage.getItem('lms_token'),
});
