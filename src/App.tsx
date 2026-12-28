import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookUser,
  Check,
  Code2,
  FileArchive,
  LogOut,
  Menu,
  Plus,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  logoutAccount,
  onUnauthorized,
  type AuthUserDTO,
} from './lib/auth.ts';
import {
  ApiError,
  bulkDeleteApi,
  bulkFavoriteApi,
  fetchContacts,
  fetchContactsForExport,
  seedSampleContactsApi,
  toggleFavoriteApi,
} from './lib/api.ts';
import {
  contactsToCsv,
  contactsToVCardBundle,
  triggerTextDownload,
} from './lib/exportImport.ts';
import type { ContactDTO, DirectorySummary } from './shared/validation.ts';
import { SignInScreen } from './components/SignInScreen.tsx';
import { ContactsView } from './components/ContactsView.tsx';
import { ContactFormModal } from './components/ContactFormModal.tsx';
import { ContactDetailPanel } from './components/ContactDetailPanel.tsx';
import { ImportCsvModal } from './components/ImportCsvModal.tsx';
import { ApiDocsView } from './components/ApiDocsView.tsx';
import { AssignmentKitView } from './components/AssignmentKitView.tsx';
import { ThemeSwitcher } from './components/ThemeSwitcher.tsx';
import { SeasonalBackground } from './components/SeasonalBackground.tsx';
import {
  applyThemeToDocument,
  getSeasonOption,
  loadSavedDarkMode,
  loadSavedSeason,
  saveDarkMode,
  saveSeason,
  type SeasonTheme,
} from './lib/theme.ts';

type Section = 'contacts' | 'favorites' | 'api' | 'kit';

const EMPTY_SUMMARY: DirectorySummary = {
  total: 0,
  favorites: 0,
  with_email: 0,
  with_address: 0,
  labels: {},
  letters: {},
};

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUserDTO | null>(null);

  const [season, setSeason] = useState<SeasonTheme>(loadSavedSeason);
  const [darkMode, setDarkMode] = useState<boolean>(loadSavedDarkMode);

  const [section, setSection] = useState<Section>('contacts');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [contacts, setContacts] = useState<ContactDTO[]>([]);
  const [summary, setSummary] = useState<DirectorySummary>(EMPTY_SUMMARY);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [labelFilter, setLabelFilter] = useState('');
  const [letterFilter, setLetterFilter] = useState('');
  const [sort, setSort] = useState<'name' | 'created_at' | 'phone_number' | 'updated_at'>('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedContact, setSelectedContact] = useState<ContactDTO | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Apply seasonal theme attribute and Tailwind v4 .dark class on <html>
  useEffect(() => {
    applyThemeToDocument(season, darkMode);
    saveSeason(season);
    saveDarkMode(darkMode);
  }, [season, darkMode]);

  // Clear user state whenever the backend reports an expired/invalid session
  useEffect(() => {
    onUnauthorized(() => {
      setAuthUser(null);
      setSelectedContact(null);
      setContacts([]);
      setSummary(EMPTY_SUMMARY);
      setTotal(0);
    });
    return () => onUnauthorized(null);
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Global keyboard shortcuts: '/' or Cmd/Ctrl+K focuses search, 'n' opens New Contact
  useEffect(() => {
    if (!authUser) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSection('contacts');
        setSelectedContact(null);
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
        return;
      }

      if (inField || createModalOpen || importModalOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        setSection('contacts');
        setSelectedContact(null);
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setCreateModalOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authUser, createModalOpen, importModalOpen]);

  // Auto-dismiss transient confirmation notice
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const inDirectorySection = section === 'contacts' || section === 'favorites';

  const loadContacts = useCallback(async () => {
    if (!authUser) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchContacts({
        search: debouncedSearch,
        favoriteOnly,
        label: labelFilter,
        letter: letterFilter,
        page,
        limit,
        sort,
        order,
      });
      setContacts(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
      setSummary(res.summary);
      if (page > res.total_pages) {
        setPage(res.total_pages);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load contacts right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    authUser,
    debouncedSearch,
    favoriteOnly,
    labelFilter,
    letterFilter,
    page,
    limit,
    sort,
    order,
  ]);

  useEffect(() => {
    if (authUser && inDirectorySection && !selectedContact) {
      void loadContacts();
    }
  }, [authUser, inDirectorySection, selectedContact, loadContacts]);

  async function handleLoadSamples() {
    setSeeding(true);
    setError(null);
    try {
      const { added } = await seedSampleContactsApi();
      setNotice(
        added > 0
          ? `Added ${added} sample contacts.`
          : 'Sample contacts are already in your directory.',
      );
      setPage(1);
      await loadContacts();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load sample contacts. Please try again.',
      );
    } finally {
      setSeeding(false);
    }
  }

  async function handleToggleFavorite(contact: ContactDTO) {
    try {
      const updated = await toggleFavoriteApi(contact.id, !contact.is_favorite);
      setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setSummary((prev) => ({
        ...prev,
        favorites: Math.max(0, prev.favorites + (updated.is_favorite ? 1 : -1)),
      }));
      if (selectedContact?.id === updated.id) {
        setSelectedContact(updated);
      }
      if (favoriteOnly && !updated.is_favorite) {
        void loadContacts();
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to update favorite status.',
      );
    }
  }

  async function handleBulkFavorite(ids: number[], isFavorite: boolean) {
    try {
      const { updated } = await bulkFavoriteApi(ids, isFavorite);
      setNotice(
        isFavorite
          ? `Starred ${updated} contact${updated === 1 ? '' : 's'}.`
          : `Unstarred ${updated} contact${updated === 1 ? '' : 's'}.`,
      );
      await loadContacts();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to update selected contacts.',
      );
    }
  }

  async function handleBulkDelete(ids: number[]) {
    try {
      const { deleted } = await bulkDeleteApi(ids);
      setNotice(`Deleted ${deleted} contact${deleted === 1 ? '' : 's'}.`);
      await loadContacts();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to delete selected contacts.',
      );
    }
  }

  async function handleExport(format: 'csv' | 'vcf') {
    setExporting(true);
    setError(null);
    try {
      const rows = await fetchContactsForExport({
        search: debouncedSearch,
        favoriteOnly,
        label: labelFilter,
        letter: letterFilter,
      });
      if (rows.length === 0) {
        setNotice('No contacts to export.');
        return;
      }
      if (format === 'csv') {
        triggerTextDownload(
          'phonebook-contacts.csv',
          contactsToCsv(rows),
          'text/csv;charset=utf-8',
        );
      } else {
        triggerTextDownload(
          'phonebook-contacts.vcf',
          contactsToVCardBundle(rows),
          'text/vcard;charset=utf-8',
        );
      }
      setNotice(`Exported ${rows.length} contacts as ${format.toUpperCase()}.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to export contacts right now.',
      );
    } finally {
      setExporting(false);
    }
  }

  function handleCreated(contact: ContactDTO) {
    setNotice(`Saved ${contact.name}.`);
    setSection('contacts');
    setFavoriteOnly(false);
    setSelectedContact(null);
    setPage(1);
    void loadContacts();
  }

  function handleUpdated(contact: ContactDTO) {
    setSelectedContact(contact);
    setContacts((prev) => prev.map((c) => (c.id === contact.id ? contact : c)));
    setNotice(`Updated ${contact.name}.`);
  }

  function handleDeleted(id: number) {
    setSelectedContact(null);
    setContacts((prev) => prev.filter((c) => c.id !== id));
    setNotice('Contact deleted.');
    void loadContacts();
  }

  function handleImported(result: { imported: number; skipped: number }) {
    const skippedNote =
      result.skipped > 0 ? ` (${result.skipped} duplicate skipped)` : '';
    setNotice(
      `Imported ${result.imported} contact${result.imported === 1 ? '' : 's'}${skippedNote}.`,
    );
    setPage(1);
    void loadContacts();
  }

  async function handleSignOut() {
    await logoutAccount();
    setAuthUser(null);
    setSelectedContact(null);
    setContacts([]);
    setSummary(EMPTY_SUMMARY);
    setTotal(0);
    setSearchInput('');
    setDebouncedSearch('');
    setFavoriteOnly(false);
    setLabelFilter('');
    setLetterFilter('');
    setPage(1);
  }

  function selectSection(next: Section) {
    setSection(next);
    setSelectedContact(null);
    setSidebarOpen(false);
    if (next === 'favorites') {
      setFavoriteOnly(true);
      setPage(1);
    } else if (next === 'contacts') {
      setFavoriteOnly(false);
      setPage(1);
    }
  }

  if (!authUser) {
    return (
      <SignInScreen
        season={season}
        darkMode={darkMode}
        onSeasonChange={setSeason}
        onDarkModeChange={setDarkMode}
        onAuthenticated={(user) => {
          setAuthUser(user);
          setSection('contacts');
          setFavoriteOnly(false);
          setPage(1);
          setError(null);
        }}
      />
    );
  }

  const navItems: Array<{
    id: Section;
    label: string;
    icon: typeof Users;
    count?: number;
  }> = [
    { id: 'contacts', label: 'All Contacts', icon: Users, count: summary.total },
    { id: 'favorites', label: 'Favorites', icon: Star, count: summary.favorites },
    { id: 'api', label: 'API Reference', icon: Code2 },
    { id: 'kit', label: 'Assignment Kit', icon: FileArchive },
  ];

  const activeSeason = getSeasonOption(season);

  const pageTitle = inDirectorySection
    ? favoriteOnly
      ? 'Favorites'
      : activeSeason.heading
    : section === 'api'
      ? 'API Reference'
      : 'Assignment Kit';

  const pageSubtitle = inDirectorySection
    ? favoriteOnly
      ? 'Starred entries kept close at hand'
      : activeSeason.subtitle
    : section === 'api'
      ? 'RESTful endpoints backed by PostgreSQL'
      : 'Downloadable FastAPI, Vue 3, and Docker deliverables';

  const userDisplay =
    authUser.display_name || authUser.email?.split('@')[0] || 'Account';

  return (
    <div className="min-h-screen bg-[var(--t-canvas)] text-[var(--t-ink)] flex relative overflow-x-clip">
      {/* Atmospheric seasonal wash + live animated weather canvas */}
      <div className="season-atmosphere" aria-hidden="true" />
      <SeasonalBackground season={season} darkMode={darkMode} />
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[264px] bg-[var(--t-surface)]/92 backdrop-blur-xs border-r border-[var(--t-border)] flex flex-col justify-between transform transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-5 py-5 border-b border-[var(--t-border)] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => selectSection('contacts')}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)] rounded"
            >
              <BookUser className="w-5 h-5 text-[var(--t-accent)]" aria-hidden="true" />
              <span className="font-display text-lg font-bold tracking-[0.08em] text-[var(--t-ink)] uppercase">
                Phonebook
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
              className="p-1.5 text-[var(--t-muted)] hover:text-[var(--t-ink)] lg:hidden cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-5 pt-3.5 pb-1 flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--t-accent-ink)]">
              {activeSeason.badge}
            </span>
          </div>

          <nav aria-label="Primary navigation" className="px-3.5 py-3 flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.id === 'favorites'
                  ? inDirectorySection && favoriteOnly
                  : item.id === 'contacts'
                    ? inDirectorySection && !favoriteOnly
                    : section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md text-[15px] border whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)] ${
                    active
                      ? 'bg-[var(--t-accent-soft)] border-[var(--t-accent-border)] text-[var(--t-ink)]'
                      : 'border-transparent text-[var(--t-muted)] hover:bg-[var(--t-surface-muted)]/60 hover:text-[var(--t-ink)]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[var(--t-accent)]' : 'text-[var(--t-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span className="text-[11px] font-mono tabular-nums text-[var(--t-muted)] bg-[var(--t-surface-muted)] px-1.5 py-0.5 rounded-[4px]">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[var(--t-border)] space-y-3 bg-black/10 dark:bg-black/20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-full text-xs font-mono font-semibold text-white flex items-center justify-center shrink-0"
              style={{
                background:
                  'linear-gradient(135deg, var(--t-accent), var(--t-secondary))',
              }}
            >
              {userDisplay.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--t-ink)] truncate leading-tight">
                {userDisplay}
              </p>
              <p className="text-[11px] font-mono text-[var(--t-muted)] truncate mt-0.5">
                {authUser.email}
              </p>
            </div>
          </div>

          <ThemeSwitcher
            season={season}
            darkMode={darkMode}
            onSeasonChange={setSeason}
            onDarkModeChange={setDarkMode}
            align="up"
          />

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-mono text-[var(--t-ink-secondary)] hover:text-[var(--t-ink)] hover:bg-[var(--t-surface-muted)] border border-[var(--t-border)] rounded-md whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Compact mobile-only bar */}
        <header className="sticky top-0 z-30 h-14 bg-[var(--t-surface)]/95 backdrop-blur-xs border-b border-[var(--t-border)] px-4 flex items-center justify-between gap-3 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
            className="p-2 -ml-2 text-[var(--t-muted)] hover:text-[var(--t-ink)] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-sm font-bold tracking-[0.08em] uppercase text-[var(--t-ink)] truncate">
            Phonebook
          </span>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            aria-label="New contact"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-white rounded-[4px] whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              background:
                'linear-gradient(135deg, var(--t-accent), var(--t-accent-hover))',
            }}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-11 py-6 lg:py-8">
          {notice && (
            <div
              role="status"
              className="mb-5 flex items-center gap-2 px-4 py-2.5 bg-[var(--t-secondary-soft)] border border-[var(--t-border-strong)] text-[var(--t-ink)] rounded-md text-sm"
            >
              <Check className="w-4 h-4 shrink-0 text-[var(--t-secondary)]" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {!selectedContact && (
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-[var(--t-border)]">
              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-[2.35rem] font-semibold tracking-tight leading-none text-[var(--t-ink)]">
                  {pageTitle}
                </h1>
                <p className="text-[16px] italic text-[var(--t-muted)] mt-2">
                  {pageSubtitle}
                </p>
              </div>
              <div className="hidden lg:flex items-center gap-4 shrink-0">
                {inDirectorySection && (
                  <span className="font-mono text-[11px] text-[var(--t-muted)] tracking-[0.04em]">
                    Press [/] search · [N] new
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono tracking-[0.05em] text-white border border-white/15 rounded-[4px] whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)]"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--t-accent), var(--t-accent-hover))',
                    boxShadow: '0 4px 18px var(--t-accent-glow)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Contact</span>
                </button>
              </div>
            </div>
          )}

          {inDirectorySection && !selectedContact && (
            <div className="space-y-5">

              <ContactsView
                contacts={contacts}
                summary={summary}
                total={total}
                page={page}
                limit={limit}
                totalPages={totalPages}
                search={searchInput}
                favoriteOnly={favoriteOnly}
                labelFilter={labelFilter}
                letterFilter={letterFilter}
                sort={sort}
                order={order}
                viewMode={viewMode}
                loading={loading}
                error={error}
                seeding={seeding}
                exporting={exporting}
                searchInputRef={searchInputRef}
                onSearchChange={setSearchInput}
                onFavoriteOnlyChange={(val) => {
                  setFavoriteOnly(val);
                  setSection(val ? 'favorites' : 'contacts');
                  setPage(1);
                }}
                onLabelFilterChange={(val) => {
                  setLabelFilter(val);
                  setPage(1);
                }}
                onLetterFilterChange={(val) => {
                  setLetterFilter(val);
                  setPage(1);
                }}
                onClearFilters={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setFavoriteOnly(false);
                  setLabelFilter('');
                  setLetterFilter('');
                  setSection('contacts');
                  setPage(1);
                }}
                onSortChange={(nextSort, nextOrder) => {
                  setSort(nextSort);
                  setOrder(nextOrder);
                  setPage(1);
                }}
                onLimitChange={(nextLimit) => {
                  setLimit(nextLimit);
                  setPage(1);
                }}
                onPageChange={setPage}
                onViewModeChange={setViewMode}
                onSelectContact={(c) => setSelectedContact(c)}
                onToggleFavorite={(c) => void handleToggleFavorite(c)}
                onBulkFavorite={handleBulkFavorite}
                onBulkDelete={handleBulkDelete}
                onOpenCreate={() => setCreateModalOpen(true)}
                onOpenImport={() => setImportModalOpen(true)}
                onExport={(fmt) => void handleExport(fmt)}
                onLoadSamples={handleLoadSamples}
                onRetry={() => void loadContacts()}
              />
            </div>
          )}

          {inDirectorySection && selectedContact && (
            <ContactDetailPanel
              contact={selectedContact}
              onBack={() => setSelectedContact(null)}
              onUpdated={handleUpdated}
              onDeleted={handleDeleted}
            />
          )}

          {section === 'api' && <ApiDocsView />}
          {section === 'kit' && <AssignmentKitView />}
        </main>
      </div>

      <ContactFormModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={handleCreated}
      />
      <ImportCsvModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={handleImported}
      />
    </div>
  );
}
