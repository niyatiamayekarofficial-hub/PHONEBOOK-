import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Upload, X } from 'lucide-react';
import {
  parseContactsCsv,
  triggerTextDownload,
  type ParsedCsvImportRow,
} from '../lib/exportImport.ts';
import { ApiError, importContactsApi } from '../lib/api.ts';

interface ImportCsvModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (result: { imported: number; skipped: number }) => void;
}

const SAMPLE_CSV = `name,phone_number,email,address,label,notes,is_favorite
Ananya Verma,+919820001122,ananya.verma@example.com,"12 Marine Drive, Mumbai",Work,"Product team",true
Daniel Brooks,+14155550177,daniel.brooks@example.com,"500 Market St, San Francisco",Client,"Vendor lead",false
`;

export function ImportCsvModal({
  open,
  onClose,
  onImported,
}: ImportCsvModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedCsvImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFileName(null);
    setRows([]);
    setError(null);
    setDragging(false);

    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !importing) onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose, importing]);

  if (!open) return null;

  const validRows = rows.filter((r) => r.valid && r.data);
  const invalidRows = rows.filter((r) => !r.valid);

  async function processFile(file: File) {
    setError(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseContactsCsv(text);
      if (parsed.length === 0) {
        setRows([]);
        setError('This CSV appears empty. Include a header row and at least one contact.');
        return;
      }
      setRows(parsed);
    } catch {
      setRows([]);
      setError('Could not read the selected file. Please choose a valid .csv file.');
    }
  }

  async function handleImport() {
    if (validRows.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const result = await importContactsApi(
        validRows.map((r) => r.data!).slice(0, 500),
      );
      onImported(result);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to import contacts. Please try again.',
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-csv-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--t-border)] flex items-center justify-between gap-4">
          <h2
            id="import-csv-title"
            className="font-display text-lg font-semibold text-[var(--t-ink)]"
          >
            Import Contacts from CSV
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close import dialog"
            className="p-2 text-[#64748B] hover:text-[var(--t-ink)] hover:bg-[var(--t-surface-muted)] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--t-muted)]">
            <span>
              Required columns: <span className="font-mono text-[var(--t-ink)]">name</span>,{' '}
              <span className="font-mono text-[var(--t-ink)]">phone_number</span>. Duplicates are skipped automatically.
            </span>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload('phonebook-template.csv', SAMPLE_CSV, 'text/csv;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 font-medium text-[var(--t-accent-ink)] hover:underline whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download template</span>
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files[0];
              if (file) void processFile(file);
            }}
            onClick={() => inputRef.current?.click()}
            className={`border border-dashed rounded-xl px-6 py-8 text-center cursor-pointer transition-colors ${
              dragging
                ? 'border-[var(--t-accent)] bg-[var(--t-accent-soft)]'
                : 'border-[var(--t-border-strong)] bg-[var(--t-surface-subtle)] hover:border-[var(--t-muted)]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void processFile(file);
              }}
            />
            <Upload className="w-6 h-6 text-[var(--t-muted)] mx-auto mb-2.5" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--t-ink)]">
              {fileName ? fileName : 'Choose a CSV file or drop it here'}
            </p>
            <p className="text-xs text-[var(--t-muted)] mt-1">
              Supports optional email, address, label, notes, and is_favorite columns
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg px-3.5 py-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[#15803D] dark:text-[#4ADE80] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {validRows.length} valid {validRows.length === 1 ? 'row' : 'rows'}
                </span>
                {invalidRows.length > 0 && (
                  <>
                    <span className="text-[var(--t-muted)]/50" aria-hidden="true">·</span>
                    <span className="text-[#B91C1C] dark:text-[#FCA5A5] font-medium">
                      {invalidRows.length} skipped (invalid)
                    </span>
                  </>
                )}
              </div>

              <div className="max-h-48 overflow-y-auto border border-[var(--t-border)] rounded-lg divide-y divide-[var(--t-border)]">
                {rows.slice(0, 8).map((row) => (
                  <div
                    key={row.rowNumber}
                    className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[var(--t-ink)] truncate">
                        {row.rawName || 'Unnamed row'}
                      </span>
                      <span className="text-[var(--t-muted)] font-mono tabular-nums ml-2">
                        {row.rawPhone}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 font-medium ${
                        row.valid
                          ? 'text-[#15803D] dark:text-[#4ADE80]'
                          : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                      }`}
                    >
                      {row.valid ? 'Ready' : row.error}
                    </span>
                  </div>
                ))}
              </div>
              {rows.length > 8 && (
                <p className="text-xs text-[var(--t-muted)] tabular-nums">
                  Showing first 8 of {rows.length} rows.
                </p>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--t-border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-sm font-medium text-[var(--t-ink-secondary)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={validRows.length === 0 || importing}
              onClick={handleImport}
              className="px-5 py-2 text-sm font-semibold text-white bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              {importing
                ? 'Importing...'
                : `Import ${validRows.length} ${validRows.length === 1 ? 'Contact' : 'Contacts'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
