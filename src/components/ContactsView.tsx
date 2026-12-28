import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  LayoutGrid,
  List,
  Mail,
  Phone,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CONTACT_LABELS,
  formatCreatedDate,
  formatPhoneDisplay,
  getAvatarTone,
  getInitials,
  type ContactDTO,
  type DirectorySummary,
} from '../shared/validation.ts';

const ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
];

interface ContactsViewProps {
  contacts: ContactDTO[];
  summary: DirectorySummary;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  search: string;
  favoriteOnly: boolean;
  labelFilter: string;
  letterFilter: string;
  sort: 'name' | 'created_at' | 'phone_number' | 'updated_at';
  order: 'asc' | 'desc';
  viewMode: 'table' | 'cards';
  loading: boolean;
  error: string | null;
  seeding: boolean;
  exporting: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (val: string) => void;
  onFavoriteOnlyChange: (val: boolean) => void;
  onLabelFilterChange: (val: string) => void;
  onLetterFilterChange: (val: string) => void;
  onClearFilters: () => void;
  onSortChange: (
    sort: 'name' | 'created_at' | 'phone_number' | 'updated_at',
    order: 'asc' | 'desc',
  ) => void;
  onLimitChange: (limit: number) => void;
  onPageChange: (page: number) => void;
  onViewModeChange: (mode: 'table' | 'cards') => void;
  onSelectContact: (contact: ContactDTO) => void;
  onToggleFavorite: (contact: ContactDTO) => void;
  onBulkFavorite: (ids: number[], isFavorite: boolean) => Promise<void>;
  onBulkDelete: (ids: number[]) => Promise<void>;
  onOpenCreate: () => void;
  onOpenImport: () => void;
  onExport: (format: 'csv' | 'vcf') => void;
  onLoadSamples: () => void;
  onRetry: () => void;
}

export function ContactsView({
  contacts,
  summary,
  total,
  page,
  limit,
  totalPages,
  search,
  favoriteOnly,
  labelFilter,
  letterFilter,
  sort,
  order,
  viewMode,
  loading,
  error,
  seeding,
  exporting,
  searchInputRef,
  onSearchChange,
  onFavoriteOnlyChange,
  onLabelFilterChange,
  onLetterFilterChange,
  onClearFilters,
  onSortChange,
  onLimitChange,
  onPageChange,
  onViewModeChange,
  onSelectContact,
  onToggleFavorite,
  onBulkFavorite,
  onBulkDelete,
  onOpenCreate,
  onOpenImport,
  onExport,
  onLoadSamples,
  onRetry,
}: ContactsViewProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkWorking, setBulkWorking] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Clear selection when visible rows change
  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => contacts.some((c) => c.id === id)));
    setConfirmBulkDelete(false);
  }, [contacts]);

  // Close export menu on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [exportMenuOpen]);

  const startIndex = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIndex = Math.min(page * limit, total);
  const sortKey = `${sort}:${order}`;
  const hasFilters = Boolean(
    search.trim() || favoriteOnly || labelFilter || letterFilter,
  );
  const allPageSelected =
    contacts.length > 0 && contacts.every((c) => selectedIds.includes(c.id));

  function toggleSelectAll() {
    if (allPageSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(contacts.map((c) => c.id));
    }
  }

  function toggleRowSelect(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleQuickCopy(id: number, phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Clipboard blocked in restricted frames
    }
  }

  async function runBulkFavorite(isFavorite: boolean) {
    setBulkWorking(true);
    try {
      await onBulkFavorite(selectedIds, isFavorite);
      setSelectedIds([]);
    } finally {
      setBulkWorking(false);
    }
  }

  async function runBulkDelete() {
    setBulkWorking(true);
    try {
      await onBulkDelete(selectedIds);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
    } finally {
      setBulkWorking(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 4-Card Editorial Metrics Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-md px-5 py-4 relative overflow-hidden">
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 w-[3px] h-full bg-[var(--t-accent)]"
          />
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--t-muted)]">
            Total contacts
          </p>
          <p className="font-display text-3xl font-bold text-[var(--t-ink)] tabular-nums mt-1 leading-none">
            {summary.total}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onFavoriteOnlyChange(!favoriteOnly)}
          className="bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-accent-border)] rounded-md px-5 py-4 text-left relative overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)]"
        >
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 w-[3px] h-full bg-[var(--t-border-strong)]"
          />
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--t-muted)]">
            Favorites
          </p>
          <p className="font-display text-3xl font-bold text-[var(--t-accent)] tabular-nums mt-1 leading-none">
            {summary.favorites}
          </p>
        </button>
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-md px-5 py-4 relative overflow-hidden">
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 w-[3px] h-full bg-[var(--t-secondary)]"
          />
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--t-muted)]">
            With email
          </p>
          <p className="font-display text-3xl font-bold text-[var(--t-ink)] tabular-nums mt-1 leading-none">
            {summary.with_email}
          </p>
        </div>
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-md px-5 py-4 relative overflow-hidden">
          <span
            aria-hidden="true"
            className="absolute top-0 left-0 w-[3px] h-full bg-[var(--t-border-strong)]"
          />
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--t-muted)]">
            With address
          </p>
          <p className="font-display text-3xl font-bold text-[var(--t-ink)] tabular-nums mt-1 leading-none">
            {summary.with_address}
          </p>
        </div>
      </div>

      {/* Primary Search & Actions Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[var(--t-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name, phone, email, notes..."
              aria-label="Search contacts"
              className="w-full pl-9 pr-11 py-2 text-[15px] bg-[var(--t-surface)] border border-[var(--t-border)] rounded-[4px] text-[var(--t-ink)] placeholder:text-[var(--t-muted)]/75 focus:outline-none focus:ring-1 focus:ring-[var(--t-accent)] focus:border-[var(--t-accent)]"
            />
            {search ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="p-1 text-[var(--t-muted)] hover:text-[var(--t-ink)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-[var(--t-muted)] bg-[var(--t-surface-muted)] border border-[var(--t-border)] rounded-[3px] pointer-events-none">
                /
              </kbd>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter scope"
            className="inline-flex items-center p-0.5 bg-[var(--t-surface)] rounded-[4px] border border-[var(--t-border)] self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => onFavoriteOnlyChange(false)}
              aria-pressed={!favoriteOnly}
              className={`px-3 py-1.5 text-xs font-mono rounded-[3px] whitespace-nowrap cursor-pointer ${
                !favoriteOnly
                  ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)]'
                  : 'text-[var(--t-muted)] hover:text-[var(--t-ink)]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => onFavoriteOnlyChange(true)}
              aria-pressed={favoriteOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-[3px] whitespace-nowrap cursor-pointer ${
                favoriteOnly
                  ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)]'
                  : 'text-[var(--t-muted)] hover:text-[var(--t-ink)]'
              }`}
            >
              <Star
                className={`w-3 h-3 ${favoriteOnly ? 'text-[var(--t-accent)] fill-current' : ''}`}
                aria-hidden="true"
              />
              <span>Favorites</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by group"
            value={labelFilter}
            onChange={(e) => onLabelFilterChange(e.target.value)}
            className="px-3 py-2 text-sm bg-[var(--t-surface)] border border-[var(--t-border)] rounded-[4px] text-[var(--t-ink)] focus:outline-none focus:ring-1 focus:ring-[var(--t-accent)] focus:border-[var(--t-accent)] cursor-pointer"
          >
            <option value="">All groups</option>
            {CONTACT_LABELS.map((item) => (
              <option key={item} value={item}>
                {item}
                {summary.labels[item] ? ` (${summary.labels[item]})` : ''}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort contacts"
            value={sortKey}
            onChange={(e) => {
              const [s, o] = e.target.value.split(':') as [
                'name' | 'created_at' | 'phone_number' | 'updated_at',
                'asc' | 'desc',
              ];
              onSortChange(s, o);
            }}
            className="px-3 py-2 text-sm bg-[var(--t-surface)] border border-[var(--t-border)] rounded-[4px] text-[var(--t-ink)] focus:outline-none focus:ring-1 focus:ring-[var(--t-accent)] focus:border-[var(--t-accent)] cursor-pointer"
          >
            <option value="name:asc">Name (A–Z)</option>
            <option value="name:desc">Name (Z–A)</option>
            <option value="updated_at:desc">Recently updated</option>
            <option value="created_at:desc">Recently added</option>
            <option value="phone_number:asc">Phone number</option>
          </select>

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-[var(--t-ink)] bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-accent-border)] rounded-[4px] whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--t-muted)]" aria-hidden="true" />
            <span>Import</span>
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={exporting || summary.total === 0}
              onClick={() => setExportMenuOpen((v) => !v)}
              aria-expanded={exportMenuOpen}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-[var(--t-ink)] bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-accent-border)] disabled:opacity-50 rounded-[4px] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--t-muted)]" aria-hidden="true" />
              <span>{exporting ? 'Exporting...' : 'Export'}</span>
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-[var(--t-surface)] border border-[var(--t-border-strong)] rounded-md shadow-xl py-1 z-20">
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExport('csv');
                  }}
                  className="w-full text-left px-3.5 py-2 text-sm text-[var(--t-ink)] hover:bg-[var(--t-surface-muted)] cursor-pointer"
                >
                  Export as CSV (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExport('vcf');
                  }}
                  className="w-full text-left px-3.5 py-2 text-sm text-[var(--t-ink)] hover:bg-[var(--t-surface-muted)] cursor-pointer"
                >
                  Export as vCard (.vcf)
                </button>
              </div>
            )}
          </div>

          <div
            role="group"
            aria-label="View layout"
            className="inline-flex items-center p-0.5 bg-[var(--t-surface)] rounded-[4px] border border-[var(--t-border)]"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              aria-pressed={viewMode === 'table'}
              aria-label="Table view"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-[3px] whitespace-nowrap cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)]'
                  : 'text-[var(--t-muted)] hover:text-[var(--t-ink)]'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Table</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('cards')}
              aria-pressed={viewMode === 'cards'}
              aria-label="Cards view"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-[3px] whitespace-nowrap cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)]'
                  : 'text-[var(--t-muted)] hover:text-[var(--t-ink)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Cards</span>
            </button>
          </div>
        </div>
      </div>

      {/* A-Z Quick Jump Index Rail */}
      {summary.total > 0 && (
        <div
          aria-label="Alphabetical quick jump"
          className="flex items-center gap-1 overflow-x-auto pb-3 border-b border-[var(--t-border)]"
        >
          <button
            type="button"
            onClick={() => onLetterFilterChange('')}
            className={`px-2 h-6 text-[10px] font-mono rounded-[3px] whitespace-nowrap shrink-0 cursor-pointer ${
              letterFilter === ''
                ? 'bg-[var(--t-accent)] text-white'
                : 'text-[var(--t-muted)] hover:bg-[var(--t-surface-muted)] hover:text-[var(--t-ink)]'
            }`}
          >
            All
          </button>
          {ALPHABET.map((ch) => {
            const count = summary.letters[ch] ?? 0;
            const active = letterFilter === ch;
            return (
              <button
                key={ch}
                type="button"
                disabled={count === 0 && !active}
                onClick={() => onLetterFilterChange(active ? '' : ch)}
                title={count > 0 ? `${count} contact${count === 1 ? '' : 's'}` : undefined}
                className={`w-6 h-6 text-[10px] font-mono rounded-[3px] shrink-0 flex items-center justify-center ${
                  active
                    ? 'bg-[var(--t-accent)] text-white cursor-pointer'
                    : count > 0
                      ? 'text-[var(--t-muted)] hover:bg-[var(--t-surface-muted)] hover:text-[var(--t-ink)] cursor-pointer'
                      : 'text-[var(--t-muted)]/25 cursor-not-allowed'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>
      )}

      {/* Bulk Selection Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[var(--t-accent-soft)] border border-[var(--t-accent-border)] rounded-xl text-sm">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[var(--t-accent-ink)] tabular-nums">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-medium text-[var(--t-accent-ink)] hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>

          {confirmBulkDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#7F1D1D] dark:text-[#FCA5A5] font-medium">
                Delete {selectedIds.length} contact{selectedIds.length === 1 ? '' : 's'}?
              </span>
              <button
                type="button"
                disabled={bulkWorking}
                onClick={() => setConfirmBulkDelete(false)}
                className="px-3 py-1 text-xs font-medium bg-[var(--t-surface)] border border-[var(--t-border-strong)] text-[var(--t-ink-secondary)] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkWorking}
                onClick={runBulkDelete}
                className="px-3 py-1 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-md cursor-pointer"
              >
                {bulkWorking ? 'Deleting...' : 'Confirm'}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkWorking}
                onClick={() => void runBulkFavorite(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[var(--t-surface)] border border-[var(--t-accent-border)] text-[var(--t-accent-ink)] hover:bg-[var(--t-surface-muted)] rounded-md cursor-pointer"
              >
                <Star className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Star</span>
              </button>
              <button
                type="button"
                disabled={bulkWorking}
                onClick={() => void runBulkFavorite(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[var(--t-surface)] border border-[var(--t-accent-border)] text-[var(--t-ink-secondary)] hover:bg-[var(--t-surface-muted)] rounded-md cursor-pointer"
              >
                <span>Unstar</span>
              </button>
              <button
                type="button"
                disabled={bulkWorking}
                onClick={() => setConfirmBulkDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[var(--t-surface)] border border-[#FECACA] dark:border-[#7F1D1D] text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/50 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-sm text-[#B91C1C] dark:text-[#FCA5A5]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 text-xs font-medium bg-[var(--t-surface)] border border-[#FECACA] dark:border-[#7F1D1D] text-[#B91C1C] dark:text-[#FCA5A5] rounded-md whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl overflow-hidden">
          <div className="divide-y divide-[var(--t-border)]">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="px-5 h-14 flex items-center gap-4 animate-pulse"
              >
                <div className="w-4 h-4 rounded-[3px] bg-[var(--t-surface-muted)] shrink-0" />
                <div className="w-[30px] h-[30px] rounded-[4px] bg-[var(--t-surface-muted)] shrink-0" />
                <div className="h-3.5 w-36 bg-[var(--t-surface-muted)] rounded" />
                <div className="h-3.5 w-32 bg-[var(--t-surface-muted)]/70 rounded ml-auto hidden sm:block" />
                <div className="h-3.5 w-44 bg-[var(--t-surface-muted)]/70 rounded hidden lg:block" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && contacts.length === 0 && (
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl px-6 py-16 text-center">
          {hasFilters ? (
            <>
              <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
                No matching contacts
              </h2>
              <p className="text-sm text-[var(--t-muted)] mt-1.5 max-w-sm mx-auto">
                No contacts match your current search or filter selection.
              </p>
              <button
                type="button"
                onClick={onClearFilters}
                className="mt-5 px-4 py-2 text-sm font-medium text-[var(--t-ink)] bg-[var(--t-surface)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap cursor-pointer"
              >
                Reset filters
              </button>
            </>
          ) : (
            <>
              <h2 className="font-display text-lg font-semibold text-[var(--t-ink)]">
                Your phonebook is empty
              </h2>
              <p className="text-sm text-[var(--t-muted)] mt-1.5 max-w-md mx-auto">
                Add your first contact, import a CSV file, or load 12 sample entries
                to explore favorites, groups, search, and pagination.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenCreate}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add First Contact</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Import CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onLoadSamples}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] disabled:opacity-60 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                  <span>{seeding ? 'Loading samples...' : 'Load Sample Contacts'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Table view */}
      {!loading && contacts.length > 0 && viewMode === 'table' && (
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--t-border)] bg-black/5 dark:bg-black/25">
                  <th className="py-3 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all contacts on this page"
                      className="w-4 h-4 rounded-[3px] border-[var(--t-border-strong)] accent-[var(--t-accent)] focus:ring-[var(--t-accent)] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 pr-2 w-9 text-[10px] font-mono text-[var(--t-muted)]">
                    <span className="sr-only">Favorite</span>★
                  </th>
                  <th className="py-3 px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)]">
                    Name
                  </th>
                  <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)]">
                    Phone number
                  </th>
                  <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] hidden md:table-cell">
                    Email
                  </th>
                  <th className="py-3 px-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] hidden lg:table-cell">
                    Added
                  </th>
                  <th className="py-3 pl-2 pr-5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--t-border)]/50">
                {contacts.map((contact) => {
                  const selected = selectedIds.includes(contact.id);
                  const isCopied = copiedId === contact.id;
                  return (
                    <tr
                      key={contact.id}
                      onClick={() => onSelectContact(contact)}
                      className={`group cursor-pointer ${
                        selected
                          ? 'bg-[var(--t-accent-soft)]'
                          : 'hover:bg-[var(--t-accent-soft)]/45'
                      }`}
                    >
                      <td
                        className="py-3 pl-4 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleRowSelect(contact.id)}
                          aria-label={`Select ${contact.name}`}
                          className="w-4 h-4 rounded-[3px] border-[var(--t-border-strong)] accent-[var(--t-accent)] focus:ring-[var(--t-accent)] cursor-pointer"
                        />
                      </td>
                      <td
                        className="py-3 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(contact)}
                          aria-label={
                            contact.is_favorite
                              ? `Unstar ${contact.name}`
                              : `Star ${contact.name}`
                          }
                          aria-pressed={contact.is_favorite}
                          className={`p-1 rounded-[3px] cursor-pointer ${
                            contact.is_favorite
                              ? 'text-[var(--t-accent)]'
                              : 'text-[var(--t-muted)]/45 hover:text-[var(--t-accent)]'
                          }`}
                        >
                          <Star
                            className={`w-4 h-4 ${contact.is_favorite ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={`w-[30px] h-[30px] rounded-[4px] border font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 ${getAvatarTone(contact.name)}`}
                          >
                            {getInitials(contact.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold text-[var(--t-ink)] truncate max-w-[210px]">
                              {contact.name}
                            </p>
                            {contact.label && (
                              <p className="text-xs text-[var(--t-muted)]">
                                {contact.label}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[13px] text-[var(--t-secondary)] tabular-nums whitespace-nowrap">
                        {formatPhoneDisplay(contact.phone_number)}
                      </td>
                      <td className="py-3 px-4 text-sm text-[var(--t-muted)] hidden md:table-cell truncate max-w-[220px]">
                        {contact.email || <span className="text-[var(--t-muted)]/50">—</span>}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px] text-[var(--t-secondary)] tabular-nums whitespace-nowrap hidden lg:table-cell">
                        {formatCreatedDate(contact.created_at)}
                      </td>
                      <td
                        className="py-3 pl-2 pr-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`tel:${contact.phone_number}`}
                            aria-label={`Call ${contact.name}`}
                            title="Call"
                            className="w-7 h-7 inline-flex items-center justify-center bg-[var(--t-surface-muted)] border border-[var(--t-border)] text-[var(--t-muted)] hover:text-[var(--t-accent)] hover:border-[var(--t-accent)] rounded-[4px]"
                          >
                            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleQuickCopy(contact.id, contact.phone_number)}
                            aria-label={`Copy phone number for ${contact.name}`}
                            title="Copy phone"
                            className="w-7 h-7 inline-flex items-center justify-center bg-[var(--t-surface-muted)] border border-[var(--t-border)] text-[var(--t-muted)] hover:text-[var(--t-accent)] hover:border-[var(--t-accent)] rounded-[4px] cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-[var(--t-secondary)]" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                          {contact.email && (
                            <a
                              href={`mailto:${contact.email}`}
                              aria-label={`Email ${contact.name}`}
                              title="Email"
                              className="w-7 h-7 hidden sm:inline-flex items-center justify-center bg-[var(--t-surface-muted)] border border-[var(--t-border)] text-[var(--t-muted)] hover:text-[var(--t-accent)] hover:border-[var(--t-accent)] rounded-[4px]"
                            >
                              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {total > 0 && (
            <div className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-black/5 dark:bg-black/25 border-t border-[var(--t-border)] font-mono text-xs text-[var(--t-muted)] tabular-nums">
              <div>
                Showing <span className="text-[var(--t-ink)]">{startIndex}</span>–
                <span className="text-[var(--t-ink)]">{endIndex}</span> of{' '}
                <span className="text-[var(--t-ink)]">{total}</span>{' '}
                {total === 1 ? 'contact' : 'contacts'}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <span>Per page:</span>
                  <select
                    value={limit}
                    onChange={(e) => onLimitChange(Number(e.target.value))}
                    className="px-2 py-1 text-xs bg-[var(--t-surface-muted)] border border-[var(--t-border)] rounded-[3px] text-[var(--t-ink)] tabular-nums cursor-pointer"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] text-[var(--t-ink)] bg-[var(--t-surface-muted)] border border-[var(--t-border)] hover:border-[var(--t-accent)] disabled:opacity-40 disabled:cursor-not-allowed rounded-[3px] whitespace-nowrap cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <span className="px-1 text-[11px] text-[var(--t-muted)] tabular-nums">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] text-[var(--t-ink)] bg-[var(--t-surface-muted)] border border-[var(--t-border)] hover:border-[var(--t-accent)] disabled:opacity-40 disabled:cursor-not-allowed rounded-[3px] whitespace-nowrap cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Card view */}
      {!loading && contacts.length > 0 && viewMode === 'cards' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {contacts.map((contact) => {
              const isCopied = copiedId === contact.id;
              return (
                <div
                  key={contact.id}
                  onClick={() => onSelectContact(contact)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectContact(contact);
                    }
                  }}
                  className="text-left bg-[var(--t-surface)] border border-[var(--t-border)] hover:border-[var(--t-accent-border)] rounded-md p-5 flex flex-col gap-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)]"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-10 h-10 rounded-[4px] border font-mono text-xs font-semibold flex items-center justify-center shrink-0 ${getAvatarTone(contact.name)}`}
                      >
                        {getInitials(contact.name)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-[var(--t-ink)] truncate">
                          {contact.name}
                        </h3>
                        <p className="font-mono text-xs text-[var(--t-secondary)] tabular-nums mt-0.5 truncate">
                          {formatPhoneDisplay(contact.phone_number)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(contact);
                      }}
                      aria-label={contact.is_favorite ? 'Remove favorite' : 'Mark favorite'}
                      className={`p-1 rounded-[3px] shrink-0 cursor-pointer ${
                        contact.is_favorite
                          ? 'text-[var(--t-accent)]'
                          : 'text-[var(--t-muted)]/45 hover:text-[var(--t-accent)]'
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 ${contact.is_favorite ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="space-y-1 text-sm text-[var(--t-muted)]">
                    <p className="truncate">
                      {contact.email || 'No email provided'}
                    </p>
                    <p className="truncate">
                      {contact.address || 'No address provided'}
                    </p>
                  </div>

                  <div
                    className="pt-3 border-t border-[var(--t-border)] flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-mono text-[11px] text-[var(--t-muted)] truncate">
                      {contact.label || formatCreatedDate(contact.created_at)}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`tel:${contact.phone_number}`}
                        aria-label={`Call ${contact.name}`}
                        className="w-7 h-7 inline-flex items-center justify-center bg-[var(--t-surface-muted)] border border-[var(--t-border)] text-[var(--t-muted)] hover:text-[var(--t-accent)] hover:border-[var(--t-accent)] rounded-[4px]"
                      >
                        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleQuickCopy(contact.id, contact.phone_number)}
                        aria-label={`Copy phone for ${contact.name}`}
                        className="w-7 h-7 inline-flex items-center justify-center bg-[var(--t-surface-muted)] border border-[var(--t-border)] text-[var(--t-muted)] hover:text-[var(--t-accent)] hover:border-[var(--t-accent)] rounded-[4px] cursor-pointer"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-[var(--t-secondary)]" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                      {contact.email && (
                        <a
                          href={`mailto:${contact.email}`}
                          aria-label={`Email ${contact.name}`}
                          className="w-7 h-7 inline-flex items-center justify-center bg-[var(--t-surface-muted)] border border-[var(--t-border)] text-[var(--t-muted)] hover:text-[var(--t-accent)] hover:border-[var(--t-accent)] rounded-[4px]"
                        >
                          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {total > 0 && (
            <div className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--t-surface)] border border-[var(--t-border)] rounded-md font-mono text-xs text-[var(--t-muted)] tabular-nums">
              <div>
                Showing <span className="text-[var(--t-ink)]">{startIndex}</span>–
                <span className="text-[var(--t-ink)]">{endIndex}</span> of{' '}
                <span className="text-[var(--t-ink)]">{total}</span>{' '}
                {total === 1 ? 'contact' : 'contacts'}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <span>Per page:</span>
                  <select
                    value={limit}
                    onChange={(e) => onLimitChange(Number(e.target.value))}
                    className="px-2 py-1 text-xs bg-[var(--t-surface-muted)] border border-[var(--t-border)] rounded-[3px] text-[var(--t-ink)] tabular-nums cursor-pointer"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                  </select>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] text-[var(--t-ink)] bg-[var(--t-surface-muted)] border border-[var(--t-border)] hover:border-[var(--t-accent)] disabled:opacity-40 disabled:cursor-not-allowed rounded-[3px] whitespace-nowrap cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <span className="px-1 text-[11px] text-[var(--t-muted)] tabular-nums">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] text-[var(--t-ink)] bg-[var(--t-surface-muted)] border border-[var(--t-border)] hover:border-[var(--t-accent)] disabled:opacity-40 disabled:cursor-not-allowed rounded-[3px] whitespace-nowrap cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
