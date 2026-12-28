import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Star, X } from 'lucide-react';
import {
  CONTACT_LABELS,
  COUNTRY_CODES,
  formatPhoneDisplay,
  normalizePhoneNumber,
  validateContactForm,
  type ContactDTO,
  type FieldErrors,
} from '../shared/validation.ts';
import { ApiError, createContactApi } from '../lib/api.ts';

interface ContactFormModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (contact: ContactDTO) => void;
}

export function ContactFormModal({
  open,
  onClose,
  onCreated,
}: ContactFormModalProps) {
  const [name, setName] = useState('');
  const [dialCode, setDialCode] = useState('+91');
  const [localPhone, setLocalPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [label, setLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setDialCode('+91');
    setLocalPhone('');
    setEmail('');
    setAddress('');
    setLabel('');
    setNotes('');
    setIsFavorite(false);
    setFieldErrors({});
    setFormError(null);

    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, submitting]);

  if (!open) return null;

  const trimmedLocal = localPhone.trim();
  const combinedRaw =
    trimmedLocal.startsWith('+') || dialCode === 'custom'
      ? trimmedLocal
      : trimmedLocal
        ? `${dialCode}${trimmedLocal}`
        : '';
  const normalizedPreview = normalizePhoneNumber(combinedRaw);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const check = validateContactForm({
      name,
      phone_number: combinedRaw,
      email,
      address,
      label,
      notes,
      is_favorite: isFavorite,
    });
    if (!check.valid || !check.data) {
      setFieldErrors(check.errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const created = await createContactApi(check.data);
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Unable to save contact. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const inputBase =
    'w-full px-3.5 py-2.5 text-sm bg-[var(--t-surface)] border rounded-[4px] text-[var(--t-ink)] placeholder:text-[var(--t-muted)]/65 focus:outline-none focus:ring-1 focus:ring-[var(--t-accent)] focus:border-[var(--t-accent)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-contact-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--t-border)] flex items-center justify-between gap-4 shrink-0">
          <h2
            id="create-contact-title"
            className="font-display text-lg font-semibold text-[var(--t-ink)]"
          >
            New Contact
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                isFavorite
                  ? 'text-[#B45309] dark:text-[#FBBF24] bg-[#FEF3C7] dark:bg-[#78350F]/40'
                  : 'text-[var(--t-muted)] hover:bg-[var(--t-surface-muted)]'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              <span>{isFavorite ? 'Favorite' : 'Star'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Close modal"
              className="p-2 text-[#64748B] hover:text-[var(--t-ink)] hover:bg-[var(--t-surface-muted)] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 overflow-y-auto">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-3.5 py-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="new-name"
              className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
            >
              Full name <span className="text-[#B91C1C] dark:text-[#F87171]">*</span>
            </label>
            <input
              id="new-name"
              type="text"
              autoFocus
              maxLength={255}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="e.g., Maya Lin"
              aria-invalid={Boolean(fieldErrors.name)}
              className={`${inputBase} ${
                fieldErrors.name
                  ? 'border-[#DC2626]'
                  : 'border-[var(--t-border-strong)]'
              }`}
            />
            {fieldErrors.name && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] mt-1.5">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="new-phone"
                className="block text-sm font-medium text-[var(--t-ink)]"
              >
                Phone number <span className="text-[#B91C1C] dark:text-[#F87171]">*</span>
              </label>
              {normalizedPreview.length >= 7 && (
                <span className="text-xs text-[var(--t-muted)] font-mono tabular-nums">
                  {formatPhoneDisplay(normalizedPreview)}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <label htmlFor="new-dial-code" className="sr-only">
                Country code
              </label>
              <select
                id="new-dial-code"
                value={dialCode}
                onChange={(e) => setDialCode(e.target.value)}
                className="w-28 shrink-0 px-2.5 py-2.5 text-sm font-mono tabular-nums bg-[var(--t-surface)] border border-[var(--t-border-strong)] rounded-lg text-[var(--t-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--t-accent)]/25 focus:border-[var(--t-accent)] cursor-pointer"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.iso} {c.code}
                  </option>
                ))}
                <option value="custom">Other</option>
              </select>
              <input
                id="new-phone"
                type="tel"
                maxLength={32}
                value={localPhone}
                onChange={(e) => {
                  setLocalPhone(e.target.value);
                  if (fieldErrors.phone_number) {
                    setFieldErrors((p) => ({ ...p, phone_number: undefined }));
                  }
                }}
                placeholder={dialCode === 'custom' ? '+1234567890' : '98201 12233'}
                aria-invalid={Boolean(fieldErrors.phone_number)}
                className={`${inputBase} font-mono tabular-nums ${
                  fieldErrors.phone_number
                    ? 'border-[#DC2626]'
                    : 'border-[var(--t-border-strong)]'
                }`}
              />
            </div>
            {fieldErrors.phone_number ? (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] mt-1.5">
                {fieldErrors.phone_number}
              </p>
            ) : (
              <p className="text-xs text-[var(--t-muted)] mt-1.5">
                Stored in international E.164 format (7–15 digits).
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-email"
                className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
              >
                Email <span className="text-xs font-normal text-[#64748B]">(optional)</span>
              </label>
              <input
                id="new-email"
                type="email"
                maxLength={255}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((p) => ({ ...p, email: undefined }));
                  }
                }}
                placeholder="maya@example.com"
                aria-invalid={Boolean(fieldErrors.email)}
                className={`${inputBase} ${
                  fieldErrors.email
                    ? 'border-[#DC2626]'
                    : 'border-[var(--t-border-strong)]'
                }`}
              />
              {fieldErrors.email && (
                <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] mt-1.5">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="new-label"
                className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
              >
                Group <span className="text-xs font-normal text-[#64748B]">(optional)</span>
              </label>
              <select
                id="new-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className={`${inputBase} border-[var(--t-border-strong)] cursor-pointer`}
              >
                <option value="">No group</option>
                {CONTACT_LABELS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="new-address"
              className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
            >
              Address <span className="text-xs font-normal text-[#64748B]">(optional)</span>
            </label>
            <textarea
              id="new-address"
              rows={2}
              maxLength={1000}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                if (fieldErrors.address) {
                  setFieldErrors((p) => ({ ...p, address: undefined }));
                }
              }}
              placeholder="Street, city, postal code"
              aria-invalid={Boolean(fieldErrors.address)}
              className={`${inputBase} resize-none ${
                fieldErrors.address
                  ? 'border-[#DC2626]'
                  : 'border-[var(--t-border-strong)]'
              }`}
            />
            {fieldErrors.address && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] mt-1.5">
                {fieldErrors.address}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="new-notes"
              className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
            >
              Notes <span className="text-xs font-normal text-[#64748B]">(optional)</span>
            </label>
            <textarea
              id="new-notes"
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (fieldErrors.notes) {
                  setFieldErrors((p) => ({ ...p, notes: undefined }));
                }
              }}
              placeholder="Best time to call, extension, context..."
              aria-invalid={Boolean(fieldErrors.notes)}
              className={`${inputBase} resize-none ${
                fieldErrors.notes
                  ? 'border-[#DC2626]'
                  : 'border-[var(--t-border-strong)]'
              }`}
            />
            {fieldErrors.notes && (
              <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] mt-1.5">
                {fieldErrors.notes}
              </p>
            )}
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-[var(--t-border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-[var(--t-ink-secondary)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)] focus-visible:ring-offset-2"
            >
              {submitting ? 'Saving...' : 'Save Contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
