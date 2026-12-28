import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import {
  extractBearerToken,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  AuthConflictError,
  createOrClaimLocalUser,
  createSession,
  findUserByEmail,
  revokeSessionToken,
} from './src/db/auth.ts';
import { hashPassword, verifyPassword } from './src/lib/password.ts';
import type { UserRecord } from './src/db/schema.ts';
import {
  bulkDeleteContacts,
  bulkFavoriteContacts,
  bulkImportContacts,
  ConflictError,
  createContact,
  deleteContact,
  getAllContactsForExport,
  getContactById,
  listContacts,
  seedSampleContacts,
  setContactFavorite,
  updateContact,
} from './src/db/contacts.ts';
import { contactPayloadSchema } from './src/shared/validation.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Simple sliding-window in-memory rate limiter for auth endpoints
const authAttempts = new Map<string, number[]>();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 25;

function checkAuthRateLimit(req: express.Request, bucket: string): boolean {
  const key = `${bucket}:${req.ip || 'unknown'}`;
  const now = Date.now();
  const recent = (authAttempts.get(key) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS,
  );
  if (recent.length >= RATE_MAX_ATTEMPTS) {
    authAttempts.set(key, recent);
    return false;
  }
  recent.push(now);
  authAttempts.set(key, recent);
  return true;
}

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(255),
  password: z.string().min(1, 'Password is required.').max(128),
});

const bulkIdsSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
});

const bulkFavoriteSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(200),
  is_favorite: z.boolean(),
});

const favoriteToggleSchema = z.object({
  is_favorite: z.boolean(),
});

const importPayloadSchema = z.object({
  contacts: z.array(contactPayloadSchema).min(1).max(500),
});

function serializeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    display_name: user.displayName,
    created_at:
      user.createdAt instanceof Date
        ? user.createdAt.toISOString()
        : String(user.createdAt),
  };
}

function parseContactId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

// -------------------- CUSTOM AUTH ENDPOINTS --------------------

app.post('/api/auth/register', async (req, res) => {
  if (!checkAuthRateLimit(req, 'register')) {
    res.status(429).json({
      error: 'Too many attempts. Please wait a few minutes and try again.',
    });
    return;
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    res.status(400).json({
      error: firstIssue?.message || 'Please check your account details.',
    });
    return;
  }

  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const user = await createOrClaimLocalUser({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
    });
    const session = await createSession(user.id);
    res.status(201).json({
      token: session.token,
      user: serializeUser(user),
    });
  } catch (error) {
    if (error instanceof AuthConflictError) {
      res.status(409).json({ error: error.message });
      return;
    }
    console.error('POST /api/auth/register failed:', error);
    res.status(500).json({ error: 'Unable to create your account right now.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  if (!checkAuthRateLimit(req, 'login')) {
    res.status(429).json({
      error: 'Too many sign-in attempts. Please wait a few minutes and try again.',
    });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }

  try {
    const user = await findUserByEmail(parsed.data.email);
    const valid = await verifyPassword(parsed.data.password, user?.passwordHash);
    if (!user || !valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session = await createSession(user.id);
    res.json({
      token: session.token,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error('POST /api/auth/login failed:', error);
    res.status(500).json({ error: 'Unable to sign you in right now.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    try {
      await revokeSessionToken(token);
    } catch (error) {
      console.error('POST /api/auth/logout failed:', error);
    }
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json(serializeUser(req.user!));
});

app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
  res.json(serializeUser(req.user!));
});

// -------------------- CONTACTS API (PROTECTED) --------------------

// GET /api/contacts - list with search, favorites, label, A-Z filter, pagination, sorting, summary
app.get('/api/contacts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;

    const search = typeof req.query['search'] === 'string' ? req.query['search'] : '';
    const favoriteOnly = req.query['favorite'] === 'true';
    const label = typeof req.query['label'] === 'string' ? req.query['label'] : '';
    const letter = typeof req.query['letter'] === 'string' ? req.query['letter'] : '';
    const pageRaw = Number.parseInt(String(req.query['page'] ?? '1'), 10);
    const limitRaw = Number.parseInt(String(req.query['limit'] ?? '10'), 10);
    const sortRaw = String(req.query['sort'] ?? 'name');
    const orderRaw = String(req.query['order'] ?? 'asc').toLowerCase();

    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
    const limit =
      Number.isFinite(limitRaw) && limitRaw > 0 && limitRaw <= 100 ? limitRaw : 10;
    const sort: 'name' | 'created_at' | 'phone_number' | 'updated_at' =
      sortRaw === 'created_at' ||
      sortRaw === 'phone_number' ||
      sortRaw === 'updated_at'
        ? sortRaw
        : 'name';
    const order: 'asc' | 'desc' = orderRaw === 'desc' ? 'desc' : 'asc';

    const result = await listContacts(user.id, {
      search,
      favoriteOnly,
      label,
      letter,
      page,
      limit,
      sort,
      order,
    });
    res.json(result);
  } catch (error) {
    console.error('GET /api/contacts failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to load contacts.';
    res.status(500).json({ error: message });
  }
});

// GET /api/contacts/export - return unpaginated contacts for CSV / vCard export
app.get('/api/contacts/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : '';
    const favoriteOnly = req.query['favorite'] === 'true';
    const label = typeof req.query['label'] === 'string' ? req.query['label'] : '';
    const letter = typeof req.query['letter'] === 'string' ? req.query['letter'] : '';
    const items = await getAllContactsForExport(user.id, {
      search,
      favoriteOnly,
      label,
      letter,
    });
    res.json({ items });
  } catch (error) {
    console.error('GET /api/contacts/export failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to export contacts.';
    res.status(500).json({ error: message });
  }
});

// POST /api/contacts/seed - load sample contacts on explicit user request
app.post('/api/contacts/seed', requireAuth, async (req: AuthRequest, res) => {
  try {
    const added = await seedSampleContacts(req.user!.id);
    res.status(201).json({ added });
  } catch (error) {
    console.error('POST /api/contacts/seed failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to load sample contacts.';
    res.status(500).json({ error: message });
  }
});

// POST /api/contacts/import - bulk import validated contacts skipping duplicates
app.post('/api/contacts/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = importPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'No valid contacts found to import (maximum 500 rows per import).',
      });
      return;
    }
    const summary = await bulkImportContacts(req.user!.id, parsed.data.contacts);
    res.status(201).json(summary);
  } catch (error) {
    console.error('POST /api/contacts/import failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to import contacts.';
    res.status(500).json({ error: message });
  }
});

// POST /api/contacts/bulk-delete - delete selected contacts
app.post('/api/contacts/bulk-delete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = bulkIdsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select at least one valid contact.' });
      return;
    }
    const deleted = await bulkDeleteContacts(req.user!.id, parsed.data.ids);
    res.json({ deleted });
  } catch (error) {
    console.error('POST /api/contacts/bulk-delete failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to delete selected contacts.';
    res.status(500).json({ error: message });
  }
});

// POST /api/contacts/bulk-favorite - star/unstar selected contacts
app.post('/api/contacts/bulk-favorite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = bulkFavoriteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bulk favorite request.' });
      return;
    }
    const updated = await bulkFavoriteContacts(
      req.user!.id,
      parsed.data.ids,
      parsed.data.is_favorite,
    );
    res.json({ updated });
  } catch (error) {
    console.error('POST /api/contacts/bulk-favorite failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to update selected contacts.';
    res.status(500).json({ error: message });
  }
});

// POST /api/contacts - create contact
app.post('/api/contacts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = contactPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      res.status(400).json({
        error: 'Please check the contact details and try again.',
        field_errors: fieldErrors,
      });
      return;
    }

    const created = await createContact(req.user!.id, parsed.data);
    res.status(201).json(created);
  } catch (error) {
    if (error instanceof ConflictError) {
      res.status(409).json({
        error: error.message,
        field_errors: { [error.field]: error.message },
      });
      return;
    }
    console.error('POST /api/contacts failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to save contact.';
    res.status(500).json({ error: message });
  }
});

// GET /api/contacts/:id - retrieve single contact
app.get('/api/contacts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseContactId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid contact ID.' });
      return;
    }
    const contact = await getContactById(req.user!.id, id);
    if (!contact) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json(contact);
  } catch (error) {
    console.error('GET /api/contacts/:id failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to load contact.';
    res.status(500).json({ error: message });
  }
});

// PATCH /api/contacts/:id/favorite - toggle favorite state
app.patch('/api/contacts/:id/favorite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseContactId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid contact ID.' });
      return;
    }
    const parsed = favoriteToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid favorite status.' });
      return;
    }
    const updated = await setContactFavorite(req.user!.id, id, parsed.data.is_favorite);
    if (!updated) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/contacts/:id/favorite failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to update favorite status.';
    res.status(500).json({ error: message });
  }
});

// PUT /api/contacts/:id - update contact
app.put('/api/contacts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseContactId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid contact ID.' });
      return;
    }

    const parsed = contactPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      res.status(400).json({
        error: 'Please check the contact details and try again.',
        field_errors: fieldErrors,
      });
      return;
    }

    const updated = await updateContact(req.user!.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    if (error instanceof ConflictError) {
      res.status(409).json({
        error: error.message,
        field_errors: { [error.field]: error.message },
      });
      return;
    }
    console.error('PUT /api/contacts/:id failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to update contact.';
    res.status(500).json({ error: message });
  }
});

// DELETE /api/contacts/:id - delete contact
app.delete('/api/contacts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = parseContactId(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid contact ID.' });
      return;
    }
    const removed = await deleteContact(req.user!.id, id);
    if (!removed) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('DELETE /api/contacts/:id failed:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to delete contact.';
    res.status(500).json({ error: message });
  }
});

// Handle unknown /api routes with JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

async function start() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    // Prevent Vite 8's dev client from opening a failing HMR WebSocket when HMR is disabled.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */',
        );
        res.setHeader('Cache-Control', 'no-cache');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
