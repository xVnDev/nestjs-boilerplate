/**
 * @file Prometheus metric names and bounded label definitions.
 */

export const METRIC_HTTP_REQUEST_DURATION_SECONDS =
  'http_server_request_duration_seconds';
export const METRIC_RATE_LIMIT_REJECTIONS_TOTAL = 'rate_limit_rejections_total';
export const METRIC_CIRCUIT_BREAKER_TRANSITIONS_TOTAL =
  'circuit_breaker_state_transitions_total';
export const METRIC_KEY_ROTATION_OPERATIONS_TOTAL =
  'key_rotation_operations_total';
export const METRIC_FIELD_ENCRYPTION_OPERATIONS_TOTAL =
  'field_encryption_operations_total';

export const HTTP_METHOD_LABELS = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS',
  'HEAD',
  'OTHER',
] as const;
export const HTTP_STATUS_CLASS_LABELS = [
  '1xx',
  '2xx',
  '3xx',
  '4xx',
  '5xx',
  'other',
] as const;

export function normalizeHttpMethod(method: unknown): string {
  const value = typeof method === 'string' ? method.toUpperCase() : 'OTHER';
  return (HTTP_METHOD_LABELS as readonly string[]).includes(value)
    ? value
    : 'OTHER';
}

export function normalizeStatusClass(statusCode: unknown): string {
  const code = typeof statusCode === 'number' ? statusCode : Number(statusCode);
  if (!Number.isFinite(code)) return 'other';
  const bucket = Math.trunc(code / 100);
  const label = `${bucket}xx`;
  return (HTTP_STATUS_CLASS_LABELS as readonly string[]).includes(label)
    ? label
    : 'other';
}

export function normalizeRouteTemplate(
  route: unknown,
  fallback = 'unmatched',
): string {
  if (typeof route !== 'string' || route.trim().length === 0) return fallback;
  // Keep route templates only (no concrete ids/query values).
  const cleaned = (route.split('?')[0] ?? '').trim();
  if (!cleaned) return fallback;
  // Express/Nest templates like /users/:id are safe; collapse accidental raw segments with digits.
  const normalized = cleaned
    .replace(/\/[0-9a-f]{8,}(?:-[0-9a-f-]{4,})?/gi, '/:id')
    .replace(/\/\d+/g, '/:id');
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}

export function normalizeBoundedLabel(
  value: unknown,
  allowed: readonly string[],
  fallback: string,
): string {
  return typeof value === 'string' && allowed.includes(value)
    ? value
    : fallback;
}
