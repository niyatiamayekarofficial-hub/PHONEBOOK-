import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookUser,
  Download,
  Eye,
  EyeOff,
  Lock,
  Search,
  Star,
  Upload,
} from 'lucide-react';
import {
  loginAccount,
  registerAccount,
  type AuthUserDTO,
} from '../lib/auth.ts';
import { getSeasonOption, type SeasonTheme } from '../lib/theme.ts';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';
import { SeasonalBackground } from './SeasonalBackground.tsx';

interface SignInScreenProps {
  season: SeasonTheme;
  darkMode: boolean;
  onSeasonChange: (season: SeasonTheme) => void;
  onDarkModeChange: (dark: boolean) => void;
  onAuthenticated: (user: AuthUserDTO) => void;
}

type AuthTab = 'login' | 'register';

export function SignInScreen({
  season,
  darkMode,
  onSeasonChange,
  onDarkModeChange,
  onAuthenticated,
}: SignInScreenProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSeason = getSeasonOption(season);

  function switchTab(next: AuthTab) {
    setTab(next);
    setError(null);
    setConfirmPassword('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    if (tab === 'register') {
      if (!name.trim()) {
        setError('Please enter your name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const result =
        tab === 'login'
          ? await loginAccount({ email: cleanedEmail, password })
          : await registerAccount({
              name: name.trim(),
              email: cleanedEmail,
              password,
            });
      onAuthenticated(result.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to authenticate right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    'w-full px-3.5 py-2.5 text-[15px] bg-[var(--t-canvas)] border border-[var(--t-border-strong)] rounded-[4px] text-[var(--t-ink)] placeholder:text-[var(--t-muted)]/60 focus:outline-none focus:ring-1 focus:ring-[var(--t-accent)] focus:border-[var(--t-accent)]';

  return (
    <div className="min-h-screen bg-[var(--t-canvas)] text-[var(--t-ink)] flex flex-col relative overflow-x-clip">
      <div className="season-atmosphere" aria-hidden="true" />
      <SeasonalBackground season={season} darkMode={darkMode} />

      <header className="relative z-10 w-full border-b border-[var(--t-border)] bg-[var(--t-surface)]/85 backdrop-blur-xs">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <BookUser className="w-5 h-5 text-[var(--t-accent)]" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-[0.08em] uppercase">
              Phonebook
            </span>
            <span className="hidden sm:inline font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--t-accent-ink)]">
              {activeSeason.badge}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitcher
              season={season}
              darkMode={darkMode}
              onSeasonChange={onSeasonChange}
              onDarkModeChange={onDarkModeChange}
              align="down"
              compact
            />
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center">
        <div className="max-w-5xl w-full mx-auto px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Pitch + Feature List */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-4">
              <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[var(--t-ink)]">
                Every contact, organized and always within reach.
              </h1>
              <p className="text-lg italic leading-relaxed text-[var(--t-muted)] max-w-xl">
                A private, searchable phonebook with custom account access, favorites,
                groups, A–Z quick jump, CSV import, and vCard export.
              </p>
            </div>

            <div className="bg-[var(--t-surface)]/92 backdrop-blur-xs border border-[var(--t-border)] rounded-md grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--t-border)]">
              <div className="divide-y divide-[var(--t-border)]">
                <div className="p-4 flex items-start gap-3">
                  <Search className="w-4 h-4 text-[var(--t-accent)] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-xs font-semibold tracking-wide uppercase text-[var(--t-ink)]">
                      Instant search & index
                    </h2>
                    <p className="text-sm text-[var(--t-muted)] mt-1 leading-snug">
                      Jump by letter or filter by name, phone, email, or notes.
                    </p>
                  </div>
                </div>
                <div className="p-4 flex items-start gap-3">
                  <Upload className="w-4 h-4 text-[var(--t-accent)] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-xs font-semibold tracking-wide uppercase text-[var(--t-ink)]">
                      Validated CSV import
                    </h2>
                    <p className="text-sm text-[var(--t-muted)] mt-1 leading-snug">
                      Preview rows and skip invalid or duplicate numbers automatically.
                    </p>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-[var(--t-border)]">
                <div className="p-4 flex items-start gap-3">
                  <Star className="w-4 h-4 text-[var(--t-secondary)] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-xs font-semibold tracking-wide uppercase text-[var(--t-ink)]">
                      Favorites & groups
                    </h2>
                    <p className="text-sm text-[var(--t-muted)] mt-1 leading-snug">
                      Pin priority people and tag Work, Family, or Client contacts.
                    </p>
                  </div>
                </div>
                <div className="p-4 flex items-start gap-3">
                  <Download className="w-4 h-4 text-[var(--t-secondary)] shrink-0 mt-1" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-xs font-semibold tracking-wide uppercase text-[var(--t-ink)]">
                      CSV & vCard export
                    </h2>
                    <p className="text-sm text-[var(--t-muted)] mt-1 leading-snug">
                      Download spreadsheets or phone-ready .vcf contact bundles.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Custom Auth Form Card */}
          <div className="lg:col-span-5">
            <div className="bg-[var(--t-surface)]/95 backdrop-blur-xs border border-[var(--t-border-strong)] rounded-md p-6 sm:p-7 shadow-xl">
              <div
                role="tablist"
                aria-label="Account access"
                className="grid grid-cols-2 p-1 bg-[var(--t-canvas)] border border-[var(--t-border)] rounded-[4px] mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'login'}
                  onClick={() => switchTab('login')}
                  className={`py-2 text-xs font-mono tracking-[0.06em] uppercase rounded-[3px] cursor-pointer ${
                    tab === 'login'
                      ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)] border border-[var(--t-accent-border)]'
                      : 'text-[var(--t-muted)] hover:text-[var(--t-ink)] border border-transparent'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'register'}
                  onClick={() => switchTab('register')}
                  className={`py-2 text-xs font-mono tracking-[0.06em] uppercase rounded-[3px] cursor-pointer ${
                    tab === 'register'
                      ? 'bg-[var(--t-accent-soft)] text-[var(--t-ink)] border border-[var(--t-accent-border)]'
                      : 'text-[var(--t-muted)] hover:text-[var(--t-ink)] border border-transparent'
                  }`}
                >
                  Create account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {tab === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] mb-1.5"
                    >
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className={inputClass}
                      required
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] mb-1.5"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputClass}
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        tab === 'login' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        tab === 'login' ? 'Enter password' : 'At least 8 characters'
                      }
                      className={`${inputClass} pr-10`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-2 text-[var(--t-muted)] hover:text-[var(--t-ink)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {tab === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-confirm"
                      className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-muted)] mb-1.5"
                    >
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className={inputClass}
                      required
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 text-sm text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-[4px] px-3.5 py-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-xs font-mono uppercase tracking-[0.08em] text-white border border-white/15 rounded-[4px] disabled:opacity-60 cursor-pointer hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--t-accent)]"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--t-accent), var(--t-accent-hover))',
                    boxShadow: '0 4px 18px var(--t-accent-glow)',
                  }}
                >
                  {loading
                    ? tab === 'login'
                      ? 'Signing in...'
                      : 'Creating account...'
                    : tab === 'login'
                      ? 'Sign in'
                      : 'Create account'}
                </button>
              </form>

              <p className="mt-5 pt-4 border-t border-[var(--t-border)] text-xs text-[var(--t-muted)] flex items-start gap-2 leading-relaxed">
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--t-secondary)]" aria-hidden="true" />
                <span>
                  {tab === 'login'
                    ? 'Passwords are stored as salted hashes in PostgreSQL and each session stays active only while signed in.'
                    : 'Already had saved contacts? Create a password with that same email to keep your existing directory.'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
