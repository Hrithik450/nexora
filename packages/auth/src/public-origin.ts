function runtimeConfiguredOrigin(): string | undefined {
  const raw =
    process.env.PUBLIC_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    process.env.VITE_APP_URL?.trim();
  return raw ? raw.replace(/\/+$/, '') : undefined;
}

export function getPublicOrigin(request: Request): string {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!host) {
    return runtimeConfiguredOrigin() ?? new URL(request.url).origin;
  }

  const proto =
    request.headers.get('x-forwarded-proto') ??
    (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function getWebAppOrigin(request: Request): string {
  return runtimeConfiguredOrigin() ?? getPublicOrigin(request);
}
