import { OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  googleId: string;
  email: string;
  name: string;
  picture: string;
  emailVerified: boolean;
}

export function getGoogleClientId(): string | undefined {
  const val =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    process.env.VITE_GOOGLE_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (!val || val.startsWith('your-google-client-id')) return undefined;
  return val;
}

function getGoogleClientSecret(): string | undefined {
  const val = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!val || val === 'your-google-client-secret') return undefined;
  return val;
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(getGoogleClientId());
}

export function getGoogleRedirectUri(origin: string): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${origin.replace(/\/+$/, '')}/api/auth/google/callback`;
}

/**
 * Verifies a Google One-Tap or Google Sign-In ID token (JWT).
 */
export async function verifyGoogleIdToken(credential: string): Promise<GoogleIdentity> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured in environment variables.');
  }

  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new Error('Invalid Google ID token payload.');
  }

  return {
    googleId: payload.sub,
    email: payload.email,
    name: payload.name || payload.email.split('@')[0],
    picture: payload.picture || '',
    emailVerified: !!payload.email_verified,
  };
}

/**
 * Builds Google OAuth 2.0 authorization URL for standard redirect callback flow.
 */
export function getGoogleOAuthLoginUrl(origin: string, state?: string): string {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.');
  }

  const redirectUri = getGoogleRedirectUri(origin);
  const client = new OAuth2Client(clientId, clientSecret, redirectUri);

  return client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'openid',
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
    ],
    state: state ?? '/',
    prompt: 'select_account',
  });
}

/**
 * Exchanges authorization code for user profile in the redirect callback.
 */
export async function exchangeGoogleCodeForUser(
  code: string,
  origin: string,
): Promise<GoogleIdentity> {
  const clientId = getGoogleClientId();
  const clientSecret = getGoogleClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.');
  }

  const redirectUri = getGoogleRedirectUri(origin);
  const client = new OAuth2Client(clientId, clientSecret, redirectUri);
  const { tokens } = await client.getToken(code);

  if (!tokens.id_token) {
    throw new Error('No ID token returned from Google token exchange.');
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: clientId,
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.sub || !payload.email) {
    throw new Error('Invalid Google token payload during code exchange.');
  }

  return {
    googleId: payload.sub,
    email: payload.email,
    name: payload.name || payload.email.split('@')[0],
    picture: payload.picture || '',
    emailVerified: !!payload.email_verified,
  };
}
