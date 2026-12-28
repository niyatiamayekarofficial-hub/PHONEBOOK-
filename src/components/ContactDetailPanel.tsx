import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Star,
  StickyNote,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  CONTACT_LABELS,
  COUNTRY_CODES,
  formatCreatedDate,
  formatPhoneDisplay,
  formatRelativeDate,
  getAvatarTone,
  getInitials,
  splitPhoneCountryCode,
  validateContactForm,
  type ContactDTO,
  type FieldErrors,
} from '../shared/validation.ts';
import {
  ApiError,
  deleteContactApi,
  toggleFavoriteApi,
  updateContactApi,
} from '../lib/api.ts';
import { contactToVCard, triggerTextDownload } from '../lib/exportImport.ts';

interface ContactDetailPanelProps {
  contact: ContactDTO;
  onBack: () => void;
  onUpdated: (contact: ContactDTO) => void;
  onDeleted: (id: number) => void;
}

export function ContactDetailPanel({
  contact,
  onBack,
  onUpdated,
  onDeleted,
}: ContactDetailPanelProps) {
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [togglingFav, setTogglingFav] = useState(false);

  const initialSplit = splitPhoneCountryCode(contact.phone_number);
  const [name, setName] = useState(contact.name);
  const [dialCode, setDialCode] = useState(initialSplit.dialCode);
  const [localPhone, setLocalPhone] = useState(initialSplit.localNumber);
  const [email, setEmail] = useState(contact.email ?? '');
  const [address, setAddress] = useState(contact.address ?? '');
  const [label, setLabel] = useState(contact.label ?? '');
  const [notes, setNotes] = useState(contact.notes ?? '');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const split = splitPhoneCountryCode(contact.phone_number);
    setName(contact.name);
    setDialCode(split.dialCode);
    setLocalPhone(split.localNumber);
    setEmail(contact.email ?? '');
    setAddress(contact.address ?? '');
    setLabel(contact.label ?? '');
    setNotes(contact.notes ?? '');
    setEditing(false);
    setConfirmingDelete(false);
    setFieldErrors({});
    setFormError(null);
  }, [contact]);

  async function handleCopyPhone() {
    try {
      await navigator.clipboard.writeText(contact.phone_number);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  async function handleToggleFavorite() {
    setTogglingFav(true);
    setFormError(null);
    try {
      const updated = await toggleFavoriteApi(contact.id, !contact.is_favorite);
      onUpdated(updated);
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : 'Unable to update favorite status.',
      );
    } finally {
      setTogglingFav(false);
    }
  }

  function handleDownloadVCard() {
    const slug = contact.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'contact';
    triggerTextDownload(
      `${slug}.vcf`,
      contactToVCard(contact),
      'text/vcard;charset=utf-8',
    );
  }

  const combinedPhone =
    localPhone.trim().startsWith('+') || dialCode === 'custom'
      ? localPhone.trim()
      : `${dialCode}${localPhone.trim()}`;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const check = validateContactForm({
      name,
      phone_number: combinedPhone,
      email,
      address,
      label,
      notes,
      is_favorite: contact.is_favorite,
    });
    if (!check.valid || !check.data) {
      setFieldErrors(check.errors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const updated = await updateContactApi(contact.id, check.data);
      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Unable to update contact. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setFormError(null);
    setDeleting(true);
    try {
      await deleteContactApi(contact.id);
      onDeleted(contact.id);
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : 'Unable to delete contact. Please try again.',
      );
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  const inputBase =
    'w-full px-3.5 py-2.5 text-sm bg-[var(--t-surface)] border rounded-lg text-[var(--t-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--t-accent)]/25 focus:border-[var(--t-accent)]';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--t-muted)] hover:text-[var(--t-ink)] whitespace-nowrap shrink-0 cursor-pointer rounded-md px-1 py-1"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Contacts</span>
        </button>

        {!editing && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadVCard}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export vCard</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(true);
                setConfirmingDelete(false);
                setFormError(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[var(--t-ink)] bg-[var(--t-surface)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5] bg-[var(--t-surface)] border border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>

      <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl overflow-hidden">
        {/* Header band */}
        <div className="p-6 sm:p-8 border-b border-[var(--t-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-5 min-w-0">
            <div
              aria-hidden="true"
              className={`w-16 h-16 rounded-full border flex items-center justify-center font-display text-xl font-semibold shrink-0 ${getAvatarTone(contact.name)}`}
            >
              {getInitials(contact.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-2xl font-semibold text-[var(--t-ink)] truncate">
                  {contact.name}
                </h1>
                <button
                  type="button"
                  disabled={togglingFav}
                  onClick={handleToggleFavorite}
                  aria-label={contact.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
                  aria-pressed={contact.is_favorite}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    contact.is_favorite
                      ? 'text-[#D97706] dark:text-[#FBBF24] hover:bg-[#FEF3C7] dark:hover:bg-[#78350F]/40'
                      : 'text-[#94A3B8] hover:text-[#D97706] hover:bg-[var(--t-surface-muted)]'
                  }`}
                >
                  <Star
                    className={`w-5 h-5 ${contact.is_favorite ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
              <p className="text-sm text-[var(--t-muted)] mt-1 flex flex-wrap items-center gap-2">
                {contact.label && (
                  <>
                    <span className="font-medium text-[var(--t-ink-secondary)]">
                      {contact.label}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="font-mono tabular-nums">ID {contact.id}</span>
                <span aria-hidden="true">·</span>
                <span>Added {formatCreatedDate(contact.created_at)}</span>
                {contact.updated_at && contact.updated_at !== contact.created_at && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Updated {formatRelativeDate(contact.updated_at)}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {!editing && (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`tel:${contact.phone_number}`}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] rounded-lg whitespace-nowrap"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span>Call</span>
              </a>
              {contact.email && (
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[var(--t-ink)] bg-[var(--t-surface-muted)] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] rounded-lg whitespace-nowrap"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>Email</span>
                </a>
              )}
            </div>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="mx-6 sm:mx-8 mt-6 flex items-start gap-2.5 text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-4 py-3"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {confirmingDelete && !editing && (
          <div className="mx-6 sm:mx-8 mt-6 p-4 bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#7F1D1D] dark:text-[#FECACA]">
              Delete <strong>{contact.name}</strong> permanently? This cannot be undone.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
                className="px-3.5 py-1.5 text-sm font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface)] border border-[var(--t-border-strong)] rounded-lg whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-3.5 py-1.5 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 rounded-lg whitespace-nowrap cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}

        {editing ? (
          <form onSubmit={handleSave} noValidate className="p-6 sm:p-8 space-y-5 max-w-2xl">
            <div>
              <label
                htmlFor="edit-name"
                className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
              >
                Full name <span className="text-[#B91C1C] dark:text-[#F87171]">*</span>
              </label>
              <input
                id="edit-name"
                type="text"
                maxLength={255}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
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
              <label
                htmlFor="edit-phone"
                className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
              >
                Phone number <span className="text-[#B91C1C] dark:text-[#F87171]">*</span>
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Country code"
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  className="w-28 shrink-0 px-2.5 py-2.5 text-sm font-mono tabular-nums bg-[var(--t-surface)] border border-[var(--t-border-strong)] rounded-lg text-[var(--t-ink)] cursor-pointer"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.iso} {c.code}
                    </option>
                  ))}
                  <option value="custom">Other</option>
                </select>
                <input
                  id="edit-phone"
                  type="tel"
                  maxLength={32}
                  value={localPhone}
                  onChange={(e) => {
                    setLocalPhone(e.target.value);
                    if (fieldErrors.phone_number) {
                      setFieldErrors((p) => ({ ...p, phone_number: undefined }));
                    }
                  }}
                  className={`${inputBase} font-mono tabular-nums ${
                    fieldErrors.phone_number
                      ? 'border-[#DC2626]'
                      : 'border-[var(--t-border-strong)]'
                  }`}
                />
              </div>
              {fieldErrors.phone_number && (
                <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5] mt-1.5">
                  {fieldErrors.phone_number}
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="edit-email"
                  className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
                >
                  Email
                </label>
                <input
                  id="edit-email"
                  type="email"
                  maxLength={255}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((p) => ({ ...p, email: undefined }));
                    }
                  }}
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
                  htmlFor="edit-label"
                  className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
                >
                  Group
                </label>
                <select
                  id="edit-label"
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
                htmlFor="edit-address"
                className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
              >
                Address
              </label>
              <textarea
                id="edit-address"
                rows={2}
                maxLength={1000}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={`${inputBase} border-[var(--t-border-strong)] resize-none`}
              />
            </div>

            <div>
              <label
                htmlFor="edit-notes"
                className="block text-sm font-medium text-[var(--t-ink)] mb-1.5"
              >
                Notes
              </label>
              <textarea
                id="edit-notes"
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${inputBase} border-[var(--t-border-strong)] resize-none`}
              />
            </div>

            <div className="pt-3 flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold text-white bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 rounded-lg whitespace-nowrap cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const split = splitPhoneCountryCode(contact.phone_number);
                  setName(contact.name);
                  setDialCode(split.dialCode);
                  setLocalPhone(split.localNumber);
                  setEmail(contact.email ?? '');
                  setAddress(contact.address ?? '');
                  setLabel(contact.label ?? '');
                  setNotes(contact.notes ?? '');
                  setFieldErrors({});
                  setFormError(null);
                  setEditing(false);
                }}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-[var(--t-ink-secondary)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <dl className="divide-y divide-[var(--t-border)]">
            <div className="px-6 sm:px-8 py-5 grid sm:grid-cols-3 gap-2 items-center">
              <dt className="text-sm font-medium text-[var(--t-muted)] flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Phone number</span>
              </dt>
              <dd className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <a
                    href={`tel:${contact.phone_number}`}
                    className="font-mono text-base font-medium text-[var(--t-ink)] hover:text-[var(--t-accent-ink)] tabular-nums"
                  >
                    {formatPhoneDisplay(contact.phone_number)}
                  </a>
                  <p className="text-xs text-[var(--t-muted)] font-mono tabular-nums mt-0.5">
                    Stored as {contact.phone_number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface-muted)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-md whitespace-nowrap cursor-pointer"
                >
                  {copiedPhone ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </dd>
            </div>

            <div className="px-6 sm:px-8 py-5 grid sm:grid-cols-3 gap-2 items-center">
              <dt className="text-sm font-medium text-[var(--t-muted)] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Email</span>
              </dt>
              <dd className="sm:col-span-2 text-sm text-[var(--t-ink)]">
                {contact.email ? (
                  <a
                    href={`mailto:${contact.email}`}
                    className="text-[var(--t-accent-ink)] hover:underline"
                  >
                    {contact.email}
                  </a>
                ) : (
                  <span className="text-[var(--t-muted)]/60">Not provided</span>
                )}
              </dd>
            </div>

            <div className="px-6 sm:px-8 py-5 grid sm:grid-cols-3 gap-2 items-center">
              <dt className="text-sm font-medium text-[var(--t-muted)] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Group</span>
              </dt>
              <dd className="sm:col-span-2 text-sm text-[var(--t-ink)]">
                {contact.label ? (
                  contact.label
                ) : (
                  <span className="text-[var(--t-muted)]/60">Ungrouped</span>
                )}
              </dd>
            </div>

            <div className="px-6 sm:px-8 py-5 grid sm:grid-cols-3 gap-2 items-start">
              <dt className="text-sm font-medium text-[var(--t-muted)] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Address</span>
              </dt>
              <dd className="sm:col-span-2 text-sm text-[var(--t-ink)] leading-relaxed">
                {contact.address ? (
                  contact.address
                ) : (
                  <span className="text-[var(--t-muted)]/60">Not provided</span>
                )}
              </dd>
            </div>

            <div className="px-6 sm:px-8 py-5 grid sm:grid-cols-3 gap-2 items-start">
              <dt className="text-sm font-medium text-[var(--t-muted)] flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Notes</span>
              </dt>
              <dd className="sm:col-span-2 text-sm text-[var(--t-ink)] leading-relaxed whitespace-pre-wrap">
                {contact.notes ? (
                  contact.notes
                ) : (
                  <span className="text-[var(--t-muted)]/60">No notes added</span>
                )}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
}
