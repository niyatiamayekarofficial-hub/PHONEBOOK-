import { authFetch } from './auth.ts';
import type {
  ContactDTO,
  ContactFormInput,
  FieldErrors,
  PaginatedContactsResponse,
} from '../shared/validation.ts';

export class ApiError extends Error {
  public readonly status: number;
  public readonly fieldErrors: FieldErrors;

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as {
      error?: string;
      field_errors?: FieldErrors;
    };
    return new ApiError(
      res.status,
      body.error || 'Something went wrong. Please try again.',
      body.field_errors ?? {},
    );
  } catch {
    return new ApiError(
      res.status,
      res.status === 401
        ? 'Your session expired. Please sign in again.'
        : 'Unable to complete the request. Please try again.',
    );
  }
}

export interface ListQueryParams {
  search?: string;
  favoriteOnly?: boolean;
  label?: string;
  letter?: string;
  page?: number;
  limit?: number;
  sort?: 'name' | 'created_at' | 'phone_number' | 'updated_at';
  order?: 'asc' | 'desc';
}

function buildQueryString(params: ListQueryParams): string {
  const qs = new URLSearchParams();
  if (params.search && params.search.trim()) {
    qs.set('search', params.search.trim());
  }
  if (params.favoriteOnly) qs.set('favorite', 'true');
  if (params.label && params.label.trim()) qs.set('label', params.label.trim());
  if (params.letter && params.letter.trim()) qs.set('letter', params.letter.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.sort) qs.set('sort', params.sort);
  if (params.order) qs.set('order', params.order);
  return qs.toString();
}

export async function fetchContacts(
  params: ListQueryParams = {},
): Promise<PaginatedContactsResponse> {
  const qs = buildQueryString({ page: 1, limit: 10, ...params });
  const res = await authFetch(`/api/contacts?${qs}`);
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as PaginatedContactsResponse;
}

export async function fetchContactsForExport(
  params: Omit<ListQueryParams, 'page' | 'limit' | 'sort' | 'order'> = {},
): Promise<ContactDTO[]> {
  const qs = buildQueryString(params);
  const res = await authFetch(`/api/contacts/export${qs ? `?${qs}` : ''}`);
  if (!res.ok) throw await parseErrorResponse(res);
  const body = (await res.json()) as { items: ContactDTO[] };
  return body.items;
}

export async function fetchContactById(id: number): Promise<ContactDTO> {
  const res = await authFetch(`/api/contacts/${id}`);
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as ContactDTO;
}

export async function createContactApi(
  payload: ContactFormInput,
): Promise<ContactDTO> {
  const res = await authFetch('/api/contacts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as ContactDTO;
}

export async function updateContactApi(
  id: number,
  payload: ContactFormInput,
): Promise<ContactDTO> {
  const res = await authFetch(`/api/contacts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as ContactDTO;
}

export async function toggleFavoriteApi(
  id: number,
  isFavorite: boolean,
): Promise<ContactDTO> {
  const res = await authFetch(`/api/contacts/${id}/favorite`, {
    method: 'PATCH',
    body: JSON.stringify({ is_favorite: isFavorite }),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as ContactDTO;
}

export async function deleteContactApi(
  id: number,
): Promise<{ deleted: boolean; id: number }> {
  const res = await authFetch(`/api/contacts/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as { deleted: boolean; id: number };
}

export async function bulkDeleteApi(ids: number[]): Promise<{ deleted: number }> {
  const res = await authFetch('/api/contacts/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as { deleted: number };
}

export async function bulkFavoriteApi(
  ids: number[],
  isFavorite: boolean,
): Promise<{ updated: number }> {
  const res = await authFetch('/api/contacts/bulk-favorite', {
    method: 'POST',
    body: JSON.stringify({ ids, is_favorite: isFavorite }),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as { updated: number };
}

export async function importContactsApi(
  contacts: ContactFormInput[],
): Promise<{ imported: number; skipped: number }> {
  const res = await authFetch('/api/contacts/import', {
    method: 'POST',
    body: JSON.stringify({ contacts }),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as { imported: number; skipped: number };
}

export async function seedSampleContactsApi(): Promise<{ added: number }> {
  const res = await authFetch('/api/contacts/seed', {
    method: 'POST',
  });
  if (!res.ok) throw await parseErrorResponse(res);
  return (await res.json()) as { added: number };
}
