/**
 * Risolve l'origine (IP/host + porta) del server backend UniHub leggendo `BACKEND_SERVER_IP` da `.env`.
 */
export function parseBackendOrigin(
  rawValue?: string | null,
  defaultPort: number | string = 3001
): string {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) {
    return `http://localhost:${defaultPort}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/\/+$/, '');
  }
  const cleanHost = trimmed.replace(/\/+$/, '');
  if (cleanHost.includes(':')) {
    if (cleanHost.startsWith('[') || cleanHost.split(':').length === 2) {
      return `http://${cleanHost}`;
    }
    return `http://[${cleanHost}]:${defaultPort}`;
  }
  return `http://${cleanHost}:${defaultPort}`;
}

export function getConfiguredBackendIp(): string {
  const metaEnv = (import.meta as any)?.env;
  const fromVite = metaEnv?.BACKEND_SERVER_IP || metaEnv?.VITE_BACKEND_SERVER_IP;
  if (fromVite) {
    return String(fromVite).trim();
  }
  if (typeof process !== 'undefined' && process.env) {
    return String(process.env.BACKEND_SERVER_IP || process.env.VITE_BACKEND_SERVER_IP || '').trim();
  }
  return '';
}

export function getBackendOrigin(defaultPort: number | string = 3001): string {
  return parseBackendOrigin(getConfiguredBackendIp(), defaultPort);
}
