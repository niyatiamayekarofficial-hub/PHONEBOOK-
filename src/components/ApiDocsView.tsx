import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface EndpointDoc {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  params?: string;
  curl: string;
  response: string;
}

const ORIGIN =
  typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

const ENDPOINTS: EndpointDoc[] = [
  {
    method: 'GET',
    path: '/api/contacts',
    summary:
      'List contacts with search, favorites, group, A–Z letter filter, sorting, pagination, and directory summary counts.',
    params: 'search, favorite (true), label, letter (A-Z or #), page, limit, sort, order',
    curl: `curl -H "Authorization: Bearer <TOKEN>" \\
  "${ORIGIN}/api/contacts?search=Maya&page=1&limit=10"`,
    response: `{
  "items": [
    {
      "id": 1,
      "name": "Maya Lin",
      "phone_number": "+14155550148",
      "email": "maya.lin@example.com",
      "address": "742 Valencia St, San Francisco, CA 94110",
      "label": "Work",
      "notes": "Design systems collaborator.",
      "is_favorite": true,
      "created_at": "2026-12-25T10:15:00.000Z",
      "updated_at": "2026-12-26T06:00:00.000Z"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 10,
  "total_pages": 1,
  "summary": { "total": 1, "favorites": 1, "with_email": 1, "with_address": 1 }
}`,
  },
  {
    method: 'POST',
    path: '/api/contacts',
    summary: 'Create a new contact. Validates phone format and enforces uniqueness.',
    curl: `curl -X POST -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Maya Lin","phone_number":"+14155550148","email":"maya.lin@example.com","label":"Work","is_favorite":true}' \\
  "${ORIGIN}/api/contacts"`,
    response: `{
  "id": 1,
  "name": "Maya Lin",
  "phone_number": "+14155550148",
  "email": "maya.lin@example.com",
  "label": "Work",
  "is_favorite": true
}`,
  },
  {
    method: 'GET',
    path: '/api/contacts/{id}',
    summary: 'Retrieve a specific contact by numeric ID.',
    curl: `curl -H "Authorization: Bearer <TOKEN>" \\
  "${ORIGIN}/api/contacts/1"`,
    response: `{
  "id": 1,
  "name": "Maya Lin",
  "phone_number": "+14155550148",
  "email": "maya.lin@example.com",
  "label": "Work",
  "notes": "Design systems collaborator.",
  "is_favorite": true
}`,
  },
  {
    method: 'PUT',
    path: '/api/contacts/{id}',
    summary: 'Update an existing contact with validation and conflict detection.',
    curl: `curl -X PUT -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Maya Lin","phone_number":"+14155550148","email":"maya@studio.io","label":"Client"}' \\
  "${ORIGIN}/api/contacts/1"`,
    response: `{
  "id": 1,
  "name": "Maya Lin",
  "phone_number": "+14155550148",
  "email": "maya@studio.io",
  "label": "Client"
}`,
  },
  {
    method: 'PATCH',
    path: '/api/contacts/{id}/favorite',
    summary: 'Star or unstar a contact.',
    curl: `curl -X PATCH -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"is_favorite":true}' \\
  "${ORIGIN}/api/contacts/1/favorite"`,
    response: `{
  "id": 1,
  "is_favorite": true
}`,
  },
  {
    method: 'DELETE',
    path: '/api/contacts/{id}',
    summary: 'Permanently delete a contact by ID.',
    curl: `curl -X DELETE -H "Authorization: Bearer <TOKEN>" \\
  "${ORIGIN}/api/contacts/1"`,
    response: `{
  "deleted": true,
  "id": 1
}`,
  },
  {
    method: 'POST',
    path: '/api/contacts/import',
    summary: 'Bulk import validated contacts (up to 500 rows), skipping duplicates.',
    curl: `curl -X POST -H "Authorization: Bearer <TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{"contacts":[{"name":"Maya Lin","phone_number":"+14155550148"}]}' \\
  "${ORIGIN}/api/contacts/import"`,
    response: `{
  "imported": 1,
  "skipped": 0
}`,
  },
  {
    method: 'GET',
    path: '/api/contacts/export',
    summary: 'Retrieve matching unpaginated contacts for CSV or vCard (.vcf) export.',
    curl: `curl -H "Authorization: Bearer <TOKEN>" \\
  "${ORIGIN}/api/contacts/export"`,
    response: `{
  "items": [ ... ]
}`,
  },
];

const SCHEMA_ROWS = [
  { column: 'id', type: 'SERIAL PRIMARY KEY', rules: 'Auto-increment identifier' },
  { column: 'name', type: 'VARCHAR(255) NOT NULL', rules: 'Required contact name' },
  {
    column: 'phone_number',
    type: 'VARCHAR(32) NOT NULL',
    rules: 'Unique per account, E.164 validated',
  },
  {
    column: 'email',
    type: 'VARCHAR(255) NULL',
    rules: 'Optional, unique per account when set',
  },
  { column: 'address', type: 'TEXT NULL', rules: 'Optional mailing address' },
  { column: 'label', type: 'VARCHAR(40) NULL', rules: 'Optional group (Work, Family, Client, etc.)' },
  { column: 'notes', type: 'TEXT NULL', rules: 'Optional freeform contact notes' },
  { column: 'is_favorite', type: 'BOOLEAN DEFAULT FALSE', rules: 'Pinned favorite flag' },
  {
    column: 'created_at',
    type: 'TIMESTAMP DEFAULT NOW()',
    rules: 'Creation timestamp',
  },
  {
    column: 'updated_at',
    type: 'TIMESTAMP DEFAULT NOW()',
    rules: 'Last updated timestamp',
  },
];

const METHOD_COLOR: Record<EndpointDoc['method'], string> = {
  GET: 'text-[var(--t-accent-ink)]',
  POST: 'text-[#15803D] dark:text-[#4ADE80]',
  PUT: 'text-[#B45309] dark:text-[#FBBF24]',
  PATCH: 'text-[#6D28D9] dark:text-[#C4B5FD]',
  DELETE: 'text-[#B91C1C] dark:text-[#F87171]',
};

export function ApiDocsView() {
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(key);
      setTimeout(() => setCopiedPath(null), 1600);
    } catch {
      // Clipboard blocked in restricted frames
    }
  }

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
          REST API Reference
        </h2>
        <p className="text-sm text-[var(--t-muted)] mt-1.5 leading-relaxed">
          All endpoints validate payloads, enforce account isolation, and return
          standard HTTP status codes (<span className="font-mono">200</span>,{' '}
          <span className="font-mono">201</span>, <span className="font-mono">400</span>,{' '}
          <span className="font-mono">404</span>, <span className="font-mono">409</span>).
        </p>
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--t-ink)]">
          Contacts Table Schema
        </h3>
        <div className="bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--t-border)] bg-[var(--t-surface-subtle)]">
                  <th className="py-2.5 pl-5 pr-4 text-xs font-semibold text-[var(--t-muted)]">
                    Column
                  </th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-[var(--t-muted)]">
                    Type
                  </th>
                  <th className="py-2.5 pl-4 pr-5 text-xs font-semibold text-[var(--t-muted)]">
                    Constraints
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--t-border)]">
                {SCHEMA_ROWS.map((row) => (
                  <tr key={row.column}>
                    <td className="py-2.5 pl-5 pr-4 font-mono text-xs font-medium text-[var(--t-ink)]">
                      {row.column}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[var(--t-ink-secondary)] whitespace-nowrap">
                      {row.type}
                    </td>
                    <td className="py-2.5 pl-4 pr-5 text-xs text-[var(--t-muted)]">
                      {row.rules}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-[var(--t-ink)]">
          Endpoints
        </h3>
        <div className="divide-y divide-[var(--t-border)] bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl overflow-hidden">
          {ENDPOINTS.map((ep) => {
            const key = `${ep.method} ${ep.path}`;
            const isCopied = copiedPath === key;
            return (
              <div key={key} className="p-5 sm:p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono text-xs font-semibold w-14 shrink-0 ${METHOD_COLOR[ep.method]}`}
                    >
                      {ep.method}
                    </span>
                    <code className="font-mono text-sm font-medium text-[var(--t-ink)] truncate">
                      {ep.path}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(key, ep.curl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface-muted)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-md self-start sm:self-auto whitespace-nowrap cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                        <span>Copied cURL</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy cURL</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-sm text-[var(--t-muted)]">
                  {ep.summary}
                </p>
                {ep.params && (
                  <p className="text-xs text-[var(--t-muted)]">
                    Query parameters: <span className="font-mono">{ep.params}</span>
                  </p>
                )}

                <div className="grid lg:grid-cols-2 gap-3 pt-1">
                  <div>
                    <p className="text-xs font-medium text-[var(--t-muted)] mb-1.5">
                      Example request
                    </p>
                    <pre className="p-3.5 bg-[#0F172A] dark:bg-[#020617] text-[#E2E8F0] rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
                      {ep.curl}
                    </pre>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[var(--t-muted)] mb-1.5">
                      Sample response
                    </p>
                    <pre className="p-3.5 bg-[var(--t-surface-subtle)] text-[var(--t-ink-secondary)] border border-[var(--t-border)] rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
                      {ep.response}
                    </pre>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
