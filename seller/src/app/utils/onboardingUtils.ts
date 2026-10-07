// Client-side helpers for the onboarding wizard (formats mirror backend Joi rules)

export const PATTERNS = {
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  pincode: /^[1-9][0-9]{5}$/,
  mobile: /^[6-9][0-9]{9}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  accountNumber: /^[0-9]{9,18}$/,
  cin: /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/,
  llpin: /^[A-Z]{3}-?[0-9]{4}$/,
};

export type FieldErrors = Record<string, string>;

/** Returns an error message or '' for a single optional-format field. */
export const checkFormat = (
  value: string | undefined,
  pattern: RegExp,
  message: string,
  required = false,
): string => {
  const v = (value || '').trim();
  if (!v) return required ? 'This field is required' : '';
  return pattern.test(v.toUpperCase()) || pattern.test(v) ? '' : message;
};

export const required = (value: unknown): string => {
  if (value === undefined || value === null) return 'This field is required';
  if (typeof value === 'string' && !value.trim()) return 'This field is required';
  return '';
};

/** Remove keys with empty-string / undefined values so Joi doesn't choke on them. */
export const compact = <T extends Record<string, any>>(obj: T): T => {
  const out: Record<string, any> = {};
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v === undefined) return;
    if (v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      const inner = compact(v);
      out[k] = inner;
    } else {
      out[k] = v;
    }
  });
  return out as T;
};

/** Absolute URL for a file served by the backend's /uploads static route. */
export const fileUrl = (path?: string): string => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  const apiBase: string = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api';
  const origin = apiBase.replace(/\/api\/?$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
};

export const isPdf = (path?: string) => !!path && /\.pdf($|\?)/i.test(path);

export const maskAccount = (acc?: string) =>
  acc && acc.length > 4 ? `${'•'.repeat(Math.max(0, acc.length - 4))}${acc.slice(-4)}` : acc || '';

export const formatAddress = (a?: {
  line1?: string;
  line2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
}) =>
  [a?.line1, a?.line2, a?.landmark, a?.city, a?.state, a?.pincode].filter(Boolean).join(', ');
