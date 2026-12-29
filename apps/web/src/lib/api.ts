import { LmsClient } from '@lms/sdk';

const baseUrl = import.meta.env.VITE_API_URL ?? '';

export const api = new LmsClient({
  baseUrl,
  getToken: () => localStorage.getItem('lms_token'),
});
