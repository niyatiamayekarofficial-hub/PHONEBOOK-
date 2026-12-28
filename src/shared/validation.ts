import { z } from 'zod';

export const CONTACT_LABELS = [
  'Personal',
  'Work',
  'Family',
  'Client',
  'Emergency',
  'Other',
] as const;

export type ContactLabel = (typeof CONTACT_LABELS)[number];

export interface CountryDialCode {
  code: string;
  iso: string;
  name: string;
}

export const COUNTRY_CODES: CountryDialCode[] = [
  { code: '+91', iso: 'IN', name: 'India' },
  { code: '+1', iso: 'US', name: 'United States / Canada' },
  { code: '+44', iso: 'GB', name: 'United Kingdom' },
  { code: '+61', iso: 'AU', name: 'Australia' },
  { code: '+49', iso: 'DE', name: 'Germany' },
  { code: '+33', iso: 'FR', name: 'France' },
  { code: '+81', iso: 'JP', name: 'Japan' },
  { code: '+65', iso: 'SG', name: 'Singapore' },
  { code: '+971', iso: 'AE', name: 'United Arab Emirates' },
  { code: '+34', iso: 'ES', name: 'Spain' },
  { code: '+46', iso: 'SE', name: 'Sweden' },
  { code: '+31', iso: 'NL', name: 'Netherlands' },
  { code: '+55', iso: 'BR', name: 'Brazil' },
  { code: '+27', iso: 'ZA', name: 'South Africa' },
];

export interface ContactDTO {
  id: number;
  name: string;
  phone_number: string;
  email: string | null;
  address: string | null;
  label: string | null;
  notes: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
}

export interface DirectorySummary {
  total: number;
  favorites: number;
  with_email: number;
  with_address: number;
  labels: Record<string, number>;
  letters: Record<string, number>;
}

export interface PaginatedContactsResponse {
  items: ContactDTO[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  summary: DirectorySummary;
}

export interface ContactFormInput {
  name: string;
  phone_number: string;
  email?: string | null;
  address?: string | null;
  label?: string | null;
  notes?: string | null;
  is_favorite?: boolean;
}

/**
 * Normalizes a human-entered phone number (e.g. "+1 (415) 555-0199") into a
 * compact canonical string (e.g. "+14155550199") for storage and uniqueness checks.
 */
export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Splits an existing phone string into matching dial code and local digits for forms.
 */
export function splitPhoneCountryCode(raw: string): {
  dialCode: string;
  localNumber: string;
} {
  const normalized = normalizePhoneNumber(raw);
  if (!normalized.startsWith('+')) {
    return { dialCode: '+91', localNumber: normalized };
  }
  const sorted = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const country of sorted) {
    if (normalized.startsWith(country.code)) {
      return {
        dialCode: country.code,
        localNumber: normalized.slice(country.code.length),
      };
    }
  }
  return { dialCode: 'custom', localNumber: normalized };
}

/**
 * Formats a normalized phone number cleanly for display without altering stored data.
 */
export function formatPhoneDisplay(raw: string): string {
  const cleaned = raw.trim();
  if (/^\+1\d{10}$/.test(cleaned)) {
    return `+1 (${cleaned.slice(2, 5)}) ${cleaned.slice(5, 8)}-${cleaned.slice(8)}`;
  }
  if (/^\+91\d{10}$/.test(cleaned)) {
    return `+91 ${cleaned.slice(3, 8)} ${cleaned.slice(8)}`;
  }
  if (/^\+44\d{10}$/.test(cleaned)) {
    return `+44 ${cleaned.slice(3, 7)} ${cleaned.slice(7)}`;
  }
  if (/^\+61\d{9}$/.test(cleaned)) {
    return `+61 ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)} ${cleaned.slice(9)}`;
  }
  if (/^\+65\d{8}$/.test(cleaned)) {
    return `+65 ${cleaned.slice(3, 7)} ${cleaned.slice(7)}`;
  }
  if (/^\+49\d{10,11}$/.test(cleaned)) {
    return `+49 ${cleaned.slice(3, 6)} ${cleaned.slice(6)}`;
  }
  if (/^\d{10}$/.test(cleaned)) {
    return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
  }
  return cleaned;
}

export const PHONE_REGEX = /^\+?[1-9]\d{6,14}$/;

export const contactPayloadSchema = z.object({
  name: z
    .string({ error: 'Name is required.' })
    .trim()
    .min(1, 'Name is required.')
    .max(255, 'Name must be 255 characters or fewer.'),
  phone_number: z
    .string({ error: 'Phone number is required.' })
    .trim()
    .min(1, 'Phone number is required.')
    .transform((val) => normalizePhoneNumber(val))
    .refine((val) => PHONE_REGEX.test(val), {
      message:
        'Enter a valid phone number (7–15 digits, e.g., +14155550199 or +919876543210).',
    }),
  email: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed.toLowerCase();
    })
    .refine(
      (val) => {
        if (val === null) return true;
        if (val.length > 255) return false;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
      },
      { message: 'Enter a valid email address (or leave it blank).' },
    ),
  address: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= 1000, {
      message: 'Address must be 1,000 characters or fewer.',
    }),
  label: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= 40, {
      message: 'Label must be 40 characters or fewer.',
    }),
  notes: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    })
    .refine((val) => val === null || val.length <= 2000, {
      message: 'Notes must be 2,000 characters or fewer.',
    }),
  is_favorite: z.boolean().optional(),
});

export interface FieldErrors {
  name?: string;
  phone_number?: string;
  email?: string;
  address?: string;
  label?: string;
  notes?: string;
}

export function validateContactForm(input: ContactFormInput): {
  valid: boolean;
  data?: z.infer<typeof contactPayloadSchema>;
  errors: FieldErrors;
} {
  const result = contactPayloadSchema.safeParse(input);
  if (result.success) {
    return { valid: true, data: result.data, errors: {} };
  }
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof FieldErrors | undefined;
    if (field && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { valid: false, errors };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-[var(--t-accent-soft)] text-[var(--t-accent-ink)] border-[var(--t-accent-border)]',
  'bg-[var(--t-secondary-soft)] text-[var(--t-secondary)] border-[var(--t-border)]',
  'bg-[var(--t-surface-muted)] text-[var(--t-ink)] border-[var(--t-border)]',
  'bg-[#c86432]/15 text-[#9a461e] border-[#c86432]/30 dark:text-[#f0a875] dark:border-[#d97736]/30',
  'bg-[#395756]/15 text-[#2d4e4c] border-[#395756]/30 dark:bg-[#62929e]/15 dark:text-[#98c2cc] dark:border-[#62929e]/30',
  'bg-[#8a7562]/15 text-[#5c4c3f] border-[#8a7562]/30 dark:bg-[#b9aba0]/15 dark:text-[#dfd5c2] dark:border-[#b9aba0]/25',
];

export function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function formatCreatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatCreatedDate(iso);
}
