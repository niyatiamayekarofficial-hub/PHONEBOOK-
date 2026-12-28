import {
  validateContactForm,
  type ContactDTO,
  type ContactFormInput,
} from '../shared/validation.ts';

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function contactsToCsv(contacts: ContactDTO[]): string {
  const header = ['name', 'phone_number', 'email', 'address', 'label', 'notes', 'is_favorite'];
  const lines = [header.join(',')];
  for (const c of contacts) {
    lines.push(
      [
        escapeCsvCell(c.name),
        escapeCsvCell(c.phone_number),
        escapeCsvCell(c.email ?? ''),
        escapeCsvCell(c.address ?? ''),
        escapeCsvCell(c.label ?? ''),
        escapeCsvCell(c.notes ?? ''),
        c.is_favorite ? 'true' : 'false',
      ].join(','),
    );
  }
  return lines.join('\r\n');
}

function escapeVCard(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function contactToVCard(contact: ContactDTO): string {
  const parts = contact.name.trim().split(/\s+/);
  const first = parts[0] ?? '';
  const last = parts.slice(1).join(' ');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(contact.name)}`,
    `N:${escapeVCard(last)};${escapeVCard(first)};;;`,
    `TEL;TYPE=CELL:${contact.phone_number}`,
  ];
  if (contact.email) {
    lines.push(`EMAIL;TYPE=INTERNET:${contact.email}`);
  }
  if (contact.address) {
    lines.push(`ADR;TYPE=HOME:;;${escapeVCard(contact.address)};;;;`);
  }
  if (contact.label) {
    lines.push(`CATEGORIES:${escapeVCard(contact.label)}`);
  }
  if (contact.notes) {
    lines.push(`NOTE:${escapeVCard(contact.notes)}`);
  }
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export function contactsToVCardBundle(contacts: ContactDTO[]): string {
  return contacts.map(contactToVCard).join('\r\n');
}

export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Lightweight RFC-4180 CSV parser supporting quoted commas and newlines.
 */
function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export interface ParsedCsvImportRow {
  rowNumber: number;
  rawName: string;
  rawPhone: string;
  valid: boolean;
  error?: string;
  data?: ContactFormInput;
}

export function parseContactsCsv(raw: string): ParsedCsvImportRow[] {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const findCol = (aliases: string[]) =>
    header.findIndex((h) => aliases.includes(h));

  const nameIdx = findCol(['name', 'full_name', 'fullname', 'contact_name']);
  const phoneIdx = findCol(['phone_number', 'phone', 'mobile', 'tel', 'telephone', 'number']);
  const emailIdx = findCol(['email', 'email_address', 'mail']);
  const addressIdx = findCol(['address', 'location', 'street']);
  const labelIdx = findCol(['label', 'group', 'category', 'tag']);
  const notesIdx = findCol(['notes', 'note', 'memo']);
  const favIdx = findCol(['is_favorite', 'favorite', 'starred']);

  if (nameIdx === -1 || phoneIdx === -1) {
    return [
      {
        rowNumber: 1,
        rawName: '',
        rawPhone: '',
        valid: false,
        error: 'CSV header must include "name" and "phone_number" (or "phone") columns.',
      },
    ];
  }

  return rows.slice(1).map((cols, idx) => {
    const rawName = (cols[nameIdx] ?? '').trim();
    const rawPhone = (cols[phoneIdx] ?? '').trim();
    const candidate: ContactFormInput = {
      name: rawName,
      phone_number: rawPhone,
      email: emailIdx >= 0 ? cols[emailIdx] ?? '' : '',
      address: addressIdx >= 0 ? cols[addressIdx] ?? '' : '',
      label: labelIdx >= 0 ? cols[labelIdx] ?? '' : '',
      notes: notesIdx >= 0 ? cols[notesIdx] ?? '' : '',
      is_favorite:
        favIdx >= 0
          ? ['true', '1', 'yes'].includes((cols[favIdx] ?? '').trim().toLowerCase())
          : false,
    };
    const result = validateContactForm(candidate);
    if (result.valid && result.data) {
      return {
        rowNumber: idx + 2,
        rawName,
        rawPhone,
        valid: true,
        data: result.data,
      };
    }
    const firstError =
      result.errors.name ||
      result.errors.phone_number ||
      result.errors.email ||
      result.errors.address ||
      'Invalid row';
    return {
      rowNumber: idx + 2,
      rawName,
      rawPhone,
      valid: false,
      error: firstError,
    };
  });
}
