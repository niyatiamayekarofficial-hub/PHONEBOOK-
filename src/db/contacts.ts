import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from './index.ts';
import { contacts, users, type ContactRecord } from './schema.ts';
import type {
  ContactDTO,
  DirectorySummary,
  PaginatedContactsResponse,
} from '../shared/validation.ts';

export class ConflictError extends Error {
  public readonly field: 'phone_number' | 'email';

  constructor(field: 'phone_number' | 'email', message: string) {
    super(message);
    this.name = 'ConflictError';
    this.field = field;
  }
}

export interface ListContactsParams {
  search?: string;
  favoriteOnly?: boolean;
  label?: string;
  letter?: string;
  page: number;
  limit: number;
  sort: 'name' | 'created_at' | 'phone_number' | 'updated_at';
  order: 'asc' | 'desc';
}

function toDTO(row: ContactRecord): ContactDTO {
  return {
    id: row.id,
    name: row.name,
    phone_number: row.phoneNumber,
    email: row.email ?? null,
    address: row.address ?? null,
    label: row.label ?? null,
    notes: row.notes ?? null,
    is_favorite: Boolean(row.isFavorite),
    created_at:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updated_at:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  };
}

function extractPgError(error: unknown): { code?: string; constraint?: string } {
  if (!error || typeof error !== 'object') return {};
  const direct = error as { code?: unknown; constraint?: unknown; cause?: unknown };
  if (typeof direct.code === 'string') {
    return {
      code: direct.code,
      constraint: typeof direct.constraint === 'string' ? direct.constraint : undefined,
    };
  }
  if (direct.cause && typeof direct.cause === 'object') {
    const cause = direct.cause as { code?: unknown; constraint?: unknown };
    return {
      code: typeof cause.code === 'string' ? cause.code : undefined,
      constraint: typeof cause.constraint === 'string' ? cause.constraint : undefined,
    };
  }
  return {};
}

function buildFilterConditions(
  userId: number,
  filters: {
    search?: string;
    favoriteOnly?: boolean;
    label?: string;
    letter?: string;
  },
): SQL {
  const conditions: SQL[] = [eq(contacts.userId, userId)];

  const trimmedSearch = filters.search?.trim() ?? '';
  if (trimmedSearch) {
    const term = `%${trimmedSearch}%`;
    const searchCond = or(
      ilike(contacts.name, term),
      ilike(contacts.phoneNumber, term),
      ilike(contacts.email, term),
      ilike(contacts.label, term),
      ilike(contacts.notes, term),
    );
    if (searchCond) conditions.push(searchCond);
  }

  if (filters.favoriteOnly) {
    conditions.push(eq(contacts.isFavorite, true));
  }

  const trimmedLabel = filters.label?.trim() ?? '';
  if (trimmedLabel) {
    conditions.push(eq(contacts.label, trimmedLabel));
  }

  const trimmedLetter = filters.letter?.trim().toUpperCase() ?? '';
  if (trimmedLetter === '#') {
    conditions.push(sql`upper(substring(${contacts.name} from 1 for 1)) !~ '^[A-Z]$'`);
  } else if (/^[A-Z]$/.test(trimmedLetter)) {
    conditions.push(sql`upper(substring(${contacts.name} from 1 for 1)) = ${trimmedLetter}`);
  }

  return and(...conditions)!;
}

export async function getDirectorySummary(userId: number): Promise<DirectorySummary> {
  const rows = await db
    .select({
      name: contacts.name,
      email: contacts.email,
      address: contacts.address,
      label: contacts.label,
      isFavorite: contacts.isFavorite,
    })
    .from(contacts)
    .where(eq(contacts.userId, userId));

  let favorites = 0;
  let withEmail = 0;
  let withAddress = 0;
  const labels: Record<string, number> = {};
  const letters: Record<string, number> = {};

  for (const r of rows) {
    if (r.isFavorite) favorites++;
    if (r.email) withEmail++;
    if (r.address) withAddress++;
    if (r.label) {
      labels[r.label] = (labels[r.label] ?? 0) + 1;
    }
    const first = r.name.trim().charAt(0).toUpperCase();
    const bucket = /^[A-Z]$/.test(first) ? first : '#';
    letters[bucket] = (letters[bucket] ?? 0) + 1;
  }

  return {
    total: rows.length,
    favorites,
    with_email: withEmail,
    with_address: withAddress,
    labels,
    letters,
  };
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
) {
  try {
    const [user] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName !== undefined ? { displayName } : {}),
        },
      })
      .returning();
    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to verify your account right now. Please try again.', {
      cause: error,
    });
  }
}

export async function listContacts(
  userId: number,
  params: ListContactsParams,
): Promise<PaginatedContactsResponse> {
  const { search, favoriteOnly, label, letter, page, limit, sort, order } = params;
  const whereClause = buildFilterConditions(userId, {
    search,
    favoriteOnly,
    label,
    letter,
  });

  const sortColumn =
    sort === 'created_at'
      ? contacts.createdAt
      : sort === 'updated_at'
        ? contacts.updatedAt
        : sort === 'phone_number'
          ? contacts.phoneNumber
          : contacts.name;
  const orderExpr = order === 'desc' ? desc(sortColumn) : asc(sortColumn);
  const offset = (page - 1) * limit;

  try {
    const [[{ count }], rows, summary] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(contacts)
        .where(whereClause),
      db
        .select()
        .from(contacts)
        .where(whereClause)
        .orderBy(desc(contacts.isFavorite), orderExpr, asc(contacts.id))
        .limit(limit)
        .offset(offset),
      getDirectorySummary(userId),
    ]);

    const total = Number(count) || 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      items: rows.map(toDTO),
      total,
      page,
      limit,
      total_pages: totalPages,
      summary,
    };
  } catch (error) {
    console.error('Database listContacts failed:', error);
    throw new Error('Unable to load contacts right now. Please try again.', {
      cause: error,
    });
  }
}

export async function getAllContactsForExport(
  userId: number,
  filters: { search?: string; favoriteOnly?: boolean; label?: string; letter?: string },
): Promise<ContactDTO[]> {
  try {
    const whereClause = buildFilterConditions(userId, filters);
    const rows = await db
      .select()
      .from(contacts)
      .where(whereClause)
      .orderBy(asc(contacts.name), asc(contacts.id));
    return rows.map(toDTO);
  } catch (error) {
    console.error('Database getAllContactsForExport failed:', error);
    throw new Error('Unable to export contacts right now. Please try again.', {
      cause: error,
    });
  }
}

export async function getContactById(
  userId: number,
  id: number,
): Promise<ContactDTO | null> {
  try {
    const [row] = await db
      .select()
      .from(contacts)
      .where(and(eq(contacts.id, id), eq(contacts.userId, userId)))
      .limit(1);
    return row ? toDTO(row) : null;
  } catch (error) {
    console.error('Database getContactById failed:', error);
    throw new Error('Unable to load contact details right now. Please try again.', {
      cause: error,
    });
  }
}

export interface ContactWriteInput {
  name: string;
  phone_number: string;
  email: string | null;
  address: string | null;
  label: string | null;
  notes: string | null;
  is_favorite?: boolean;
}

export async function createContact(
  userId: number,
  input: ContactWriteInput,
): Promise<ContactDTO> {
  try {
    const [created] = await db
      .insert(contacts)
      .values({
        userId,
        name: input.name,
        phoneNumber: input.phone_number,
        email: input.email,
        address: input.address,
        label: input.label,
        notes: input.notes,
        isFavorite: Boolean(input.is_favorite),
      })
      .returning();
    return toDTO(created);
  } catch (error) {
    const pgErr = extractPgError(error);
    if (pgErr.code === '23505') {
      if (pgErr.constraint?.includes('email')) {
        throw new ConflictError(
          'email',
          'A contact with this email address already exists.',
        );
      }
      throw new ConflictError(
        'phone_number',
        'A contact with this phone number already exists.',
      );
    }
    console.error('Database createContact failed:', error);
    throw new Error('Unable to save contact right now. Please try again.', {
      cause: error,
    });
  }
}

export async function updateContact(
  userId: number,
  id: number,
  input: ContactWriteInput,
): Promise<ContactDTO | null> {
  try {
    const [updated] = await db
      .update(contacts)
      .set({
        name: input.name,
        phoneNumber: input.phone_number,
        email: input.email,
        address: input.address,
        label: input.label,
        notes: input.notes,
        ...(input.is_favorite !== undefined ? { isFavorite: input.is_favorite } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(contacts.id, id), eq(contacts.userId, userId)))
      .returning();
    return updated ? toDTO(updated) : null;
  } catch (error) {
    const pgErr = extractPgError(error);
    if (pgErr.code === '23505') {
      if (pgErr.constraint?.includes('email')) {
        throw new ConflictError(
          'email',
          'Another contact already uses this email address.',
        );
      }
      throw new ConflictError(
        'phone_number',
        'Another contact already uses this phone number.',
      );
    }
    console.error('Database updateContact failed:', error);
    throw new Error('Unable to update contact right now. Please try again.', {
      cause: error,
    });
  }
}

export async function setContactFavorite(
  userId: number,
  id: number,
  isFavorite: boolean,
): Promise<ContactDTO | null> {
  try {
    const [updated] = await db
      .update(contacts)
      .set({ isFavorite, updatedAt: new Date() })
      .where(and(eq(contacts.id, id), eq(contacts.userId, userId)))
      .returning();
    return updated ? toDTO(updated) : null;
  } catch (error) {
    console.error('Database setContactFavorite failed:', error);
    throw new Error('Unable to update favorite status right now.', {
      cause: error,
    });
  }
}

export async function deleteContact(userId: number, id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(contacts)
      .where(and(eq(contacts.id, id), eq(contacts.userId, userId)))
      .returning({ id: contacts.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteContact failed:', error);
    throw new Error('Unable to delete contact right now. Please try again.', {
      cause: error,
    });
  }
}

export async function bulkDeleteContacts(
  userId: number,
  ids: number[],
): Promise<number> {
  if (ids.length === 0) return 0;
  try {
    const deleted = await db
      .delete(contacts)
      .where(and(eq(contacts.userId, userId), inArray(contacts.id, ids)))
      .returning({ id: contacts.id });
    return deleted.length;
  } catch (error) {
    console.error('Database bulkDeleteContacts failed:', error);
    throw new Error('Unable to delete selected contacts right now.', {
      cause: error,
    });
  }
}

export async function bulkFavoriteContacts(
  userId: number,
  ids: number[],
  isFavorite: boolean,
): Promise<number> {
  if (ids.length === 0) return 0;
  try {
    const updated = await db
      .update(contacts)
      .set({ isFavorite, updatedAt: new Date() })
      .where(and(eq(contacts.userId, userId), inArray(contacts.id, ids)))
      .returning({ id: contacts.id });
    return updated.length;
  } catch (error) {
    console.error('Database bulkFavoriteContacts failed:', error);
    throw new Error('Unable to update selected contacts right now.', {
      cause: error,
    });
  }
}

export async function bulkImportContacts(
  userId: number,
  items: ContactWriteInput[],
): Promise<{ imported: number; skipped: number }> {
  if (items.length === 0) return { imported: 0, skipped: 0 };
  try {
    const inserted = await db
      .insert(contacts)
      .values(
        items.map((item) => ({
          userId,
          name: item.name,
          phoneNumber: item.phone_number,
          email: item.email,
          address: item.address,
          label: item.label,
          notes: item.notes,
          isFavorite: Boolean(item.is_favorite),
        })),
      )
      .onConflictDoNothing()
      .returning({ id: contacts.id });

    return {
      imported: inserted.length,
      skipped: items.length - inserted.length,
    };
  } catch (error) {
    console.error('Database bulkImportContacts failed:', error);
    throw new Error('Unable to import contacts right now. Please try again.', {
      cause: error,
    });
  }
}

const SAMPLE_CONTACTS = [
  {
    name: 'Aarav Kulkarni',
    phoneNumber: '+919820112233',
    email: 'aarav.kulkarni@example.com',
    address: '402 Linking Road, Bandra West, Mumbai 400050',
    label: 'Work',
    notes: 'Product engineering lead — prefers WhatsApp or calls after 10 AM IST.',
    isFavorite: true,
  },
  {
    name: 'Elena Rostova',
    phoneNumber: '+447700900412',
    email: 'elena.rostova@example.co.uk',
    address: '18 Clerkenwell Green, London EC1R 0DP',
    label: 'Client',
    notes: 'Quarterly design review point of contact.',
    isFavorite: true,
  },
  {
    name: 'Maya Lin',
    phoneNumber: '+14155550148',
    email: 'maya.lin@example.com',
    address: '742 Valencia St, San Francisco, CA 94110',
    label: 'Work',
    notes: 'Design systems collaborator (PST timezone).',
    isFavorite: false,
  },
  {
    name: 'Rohan Deshmukh',
    phoneNumber: '+919811445566',
    email: 'rohan.deshmukh@example.in',
    address: '14 Koregaon Park, Pune 411001',
    label: 'Family',
    notes: 'Reachable anytime on weekends.',
    isFavorite: true,
  },
  {
    name: 'Hannah Lindqvist',
    phoneNumber: '+46701234567',
    email: 'hannah.l@example.se',
    address: 'Drottninggatan 52, 111 21 Stockholm',
    label: 'Client',
    notes: 'Nordic partner team.',
    isFavorite: false,
  },
  {
    name: 'David Okafor',
    phoneNumber: '+12125550192',
    email: 'david.okafor@example.com',
    address: '295 Lafayette St, New York, NY 10012',
    label: 'Work',
    notes: 'Finance & vendor approvals.',
    isFavorite: false,
  },
  {
    name: 'Priya Nair',
    phoneNumber: '+919845098765',
    email: 'priya.nair@example.in',
    address: '88 Indiranagar 100 Feet Rd, Bengaluru 560038',
    label: 'Personal',
    notes: 'Met at Cloud Summit Bengaluru.',
    isFavorite: false,
  },
  {
    name: 'Kenji Takahashi',
    phoneNumber: '+819012345678',
    email: 'kenji.t@example.jp',
    address: '2-14-6 Shibuya, Tokyo 150-0002',
    label: 'Client',
    notes: 'Best reached mornings JST.',
    isFavorite: false,
  },
  {
    name: 'Sofia Mendoza',
    phoneNumber: '+34612345678',
    email: 'sofia.mendoza@example.es',
    address: 'Carrer de Provença 281, 08037 Barcelona',
    label: 'Personal',
    notes: null,
    isFavorite: false,
  },
  {
    name: 'Liam Gallagher',
    phoneNumber: '+61412345678',
    email: 'liam.g@example.com.au',
    address: '45 Flinders Lane, Melbourne VIC 3000',
    label: 'Other',
    notes: 'Conference organizer.',
    isFavorite: false,
  },
  {
    name: 'Nadia Benali',
    phoneNumber: '+33612345678',
    email: 'nadia.benali@example.fr',
    address: '11 Rue Oberkampf, 75011 Paris',
    label: 'Work',
    notes: 'Paris operations contact.',
    isFavorite: false,
  },
  {
    name: 'Marcus Weber',
    phoneNumber: '+491701234567',
    email: 'marcus.weber@example.de',
    address: 'Torstraße 94, 10119 Berlin',
    label: 'Emergency',
    notes: '24/7 on-call infrastructure escalation.',
    isFavorite: false,
  },
];

export async function seedSampleContacts(userId: number): Promise<number> {
  try {
    const inserted = await db
      .insert(contacts)
      .values(
        SAMPLE_CONTACTS.map((c) => ({
          userId,
          name: c.name,
          phoneNumber: c.phoneNumber,
          email: c.email,
          address: c.address,
          label: c.label,
          notes: c.notes,
          isFavorite: c.isFavorite,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: contacts.id });
    return inserted.length;
  } catch (error) {
    console.error('Database seedSampleContacts failed:', error);
    throw new Error('Unable to load sample contacts right now. Please try again.', {
      cause: error,
    });
  }
}
