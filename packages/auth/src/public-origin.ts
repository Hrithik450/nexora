function runtimeConfiguredOrigin(): string | undefined {
  const raw =
    process.env.PUBLIC_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    process.env.VITE_APP_URL?.trim();
  return raw ? raw.replace(/\/+$/, '') : undefined;
}

export function getPublicOrigin(request: Request): string {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const configured = runtimeConfiguredOrigin();
  if (!host) {
    return configured ?? new URL(request.url).origin;
  }

  if (configured) {
    try {
      const parsedConfigured = new URL(configured);
      if (parsedConfigured.host === host) {
        return parsedConfigured.origin;
      }
    } catch {
      // ignore invalid configured URL
    }
  }

  const rawProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto =
    rawProto ||
    (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function getWebAppOrigin(request: Request): string {
  return runtimeConfiguredOrigin() ?? getPublicOrigin(request);
}
