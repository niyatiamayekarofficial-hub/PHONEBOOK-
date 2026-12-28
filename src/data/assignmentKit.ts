import knowledgeDocContent from '../../KNOWLEDGE_DOC.md?raw';

export interface KitFile {
  path: string;
  group: 'Backend (FastAPI)' | 'Frontend (Vue 3)' | 'Docker & CI/CD' | 'Documentation';
  language: string;
  summary: string;
  content: string;
}

export const ASSIGNMENT_KIT_FILES: KitFile[] = [
  // -------------------- BACKEND (FASTAPI + SQLALCHEMY + POSTGRESQL) --------------------
  {
    path: 'backend/app/__init__.py',
    group: 'Backend (FastAPI)',
    language: 'python',
    summary: 'Marks app directory as a Python package for clean imports and pytest.',
    content: '',
  },
  {
    path: 'backend/app/database.py',
    group: 'Backend (FastAPI)',
    language: 'python',
    summary: 'SQLAlchemy engine and session factory with SQLite thread-safe support for unit tests.',
    content: `import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/phonebook",
)

connect_args = (
    {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
)

engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
`,
  },
  {
    path: 'backend/app/models.py',
    group: 'Backend (FastAPI)',
    language: 'python',
    summary: 'SQLAlchemy Contact model matching the required PostgreSQL schema.',
    content: `from sqlalchemy import Column, Integer, String, Text, DateTime, func
from .database import Base


class Contact(Base):
    __tablename__ = "contacts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False, index=True)
    phone_number = Column(String(32), nullable=False, unique=True, index=True)
    email = Column(String(255), nullable=True, unique=True)
    address = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
`,
  },
  {
    path: 'backend/app/schemas.py',
    group: 'Backend (FastAPI)',
    language: 'python',
    summary: 'Pydantic v2 request/response schemas with E.164 phone number validation.',
    content: `import re
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

PHONE_PATTERN = re.compile(r"^\\+?[1-9]\\d{6,14}$")


def normalize_phone(value: str) -> str:
    trimmed = value.strip()
    has_plus = trimmed.startswith("+")
    digits = re.sub(r"\\D", "", trimmed)
    if not digits:
        return ""
    return f"+{digits}" if has_plus else digits


class ContactBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    phone_number: str = Field(..., min_length=7, max_length=32)
    email: Optional[EmailStr] = None
    address: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Name is required.")
        return cleaned

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        normalized = normalize_phone(v)
        if not PHONE_PATTERN.match(normalized):
            raise ValueError(
                "Enter a valid phone number (7-15 digits, e.g., +1234567890)."
            )
        return normalized

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, v):
        if isinstance(v, str):
            stripped = v.strip().lower()
            return stripped if stripped else None
        return v

    @field_validator("address", mode="before")
    @classmethod
    def empty_address_to_none(cls, v):
        if isinstance(v, str):
            stripped = v.strip()
            return stripped if stripped else None
        return v


class ContactCreate(ContactBase):
    pass


class ContactUpdate(ContactBase):
    pass


class ContactResponse(ContactBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PaginatedContacts(BaseModel):
    items: list[ContactResponse]
    total: int
    page: int
    limit: int
    total_pages: int
`,
  },
  {
    path: 'backend/app/main.py',
    group: 'Backend (FastAPI)',
    language: 'python',
    summary: 'FastAPI REST API with CRUD endpoints, search, pagination, and duplicate handling.',
    content: `import math
import os
from typing import Optional
from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import Base, engine, get_db
from .models import Contact
from .schemas import ContactCreate, ContactResponse, ContactUpdate, PaginatedContacts

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Phonebook API", version="1.0.0")

allowed_origins = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:8080"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/contacts", response_model=PaginatedContacts)
def list_contacts(
    search: Optional[str] = Query(
        default=None, description="Search contacts by name or phone number"
    ),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(Contact)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Contact.name.ilike(term),
                Contact.phone_number.ilike(term),
                Contact.email.ilike(term),
            )
        )

    total = query.count()
    items = (
        query.order_by(Contact.name.asc(), Contact.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    total_pages = max(1, math.ceil(total / limit))
    return PaginatedContacts(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@app.post("/contacts", response_model=ContactResponse, status_code=status.HTTP_201_CREATED)
def create_contact(payload: ContactCreate, db: Session = Depends(get_db)):
    contact = Contact(**payload.model_dump())
    db.add(contact)
    try:
        db.commit()
        db.refresh(contact)
        return contact
    except IntegrityError as exc:
        db.rollback()
        message = str(exc.orig).lower()
        if "email" in message:
            detail = "A contact with this email address already exists."
        elif "phone_number" in message:
            detail = "A contact with this phone number already exists."
        else:
            detail = "A contact with that phone number or email already exists."
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


@app.get("/contacts/{contact_id}", response_model=ContactResponse)
def get_contact(contact_id: int, db: Session = Depends(get_db)):
    contact = db.query(Contact).filter(Contact.id == contact_id).first()
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found."
        )
    return contact


@app.put("/contacts/{contact_id}", response_model=ContactResponse)
def update_contact(contact_id: int, payload: ContactUpdate, db: Session = Depends(get_db)):
    contact = db.query(Contact).filter(Contact.id == contact_id).first()
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found."
        )

    for key, value in payload.model_dump().items():
        setattr(contact, key, value)

    try:
        db.commit()
        db.refresh(contact)
        return contact
    except IntegrityError as exc:
        db.rollback()
        message = str(exc.orig).lower()
        if "email" in message:
            detail = "Another contact already uses this email address."
        elif "phone_number" in message:
            detail = "Another contact already uses this phone number."
        else:
            detail = "Another contact already uses that phone number or email."
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


@app.delete("/contacts/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db)):
    contact = db.query(Contact).filter(Contact.id == contact_id).first()
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found."
        )
    db.delete(contact)
    db.commit()
    return {"deleted": True, "id": contact_id}
`,
  },
  {
    path: 'backend/requirements.txt',
    group: 'Backend (FastAPI)',
    language: 'text',
    summary: 'Python dependencies for FastAPI, SQLAlchemy, PostgreSQL, and pytest.',
    content: `fastapi==0.115.6
uvicorn[standard]==0.34.0
sqlalchemy==2.0.36
psycopg2-binary==2.9.10
pydantic[email]==2.10.4
pytest==8.3.4
httpx==0.28.1
`,
  },
  {
    path: 'backend/pytest.ini',
    group: 'Backend (FastAPI)',
    language: 'ini',
    summary: 'Ensures backend package root is on sys.path when running pytest.',
    content: `[pytest]
pythonpath = .
testpaths = tests
`,
  },
  {
    path: 'backend/tests/test_contacts.py',
    group: 'Backend (FastAPI)',
    language: 'python',
    summary: 'Unit tests covering CRUD operations, validation, search, pagination, and conflicts.',
    content: `import os
import pytest
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_phonebook.db"

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


def test_create_and_fetch_contact():
    res = client.post(
        "/contacts",
        json={
            "name": "Maya Lin",
            "phone_number": "+1 (415) 555-0148",
            "email": "maya@example.com",
            "address": "742 Valencia St, San Francisco",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["phone_number"] == "+14155550148"
    assert "created_at" in data

    fetched = client.get(f"/contacts/{data['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "Maya Lin"


def test_search_and_pagination():
    client.post("/contacts", json={"name": "Aarav Kulkarni", "phone_number": "+919820112233"})
    client.post("/contacts", json={"name": "Elena Rostova", "phone_number": "+447700900412"})
    client.post("/contacts", json={"name": "Maya Lin", "phone_number": "+14155550148"})

    res = client.get("/contacts?page=1&limit=2")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 3
    assert body["total_pages"] == 2
    assert len(body["items"]) == 2

    searched = client.get("/contacts?search=9820")
    assert searched.status_code == 200
    assert searched.json()["total"] == 1
    assert searched.json()["items"][0]["name"] == "Aarav Kulkarni"


def test_duplicate_phone_and_email_return_409():
    payload = {
        "name": "Aarav",
        "phone_number": "+919820112233",
        "email": "aarav@example.com",
    }
    assert client.post("/contacts", json=payload).status_code == 201
    assert client.post("/contacts", json=payload).status_code == 409
    assert (
        client.post(
            "/contacts",
            json={
                "name": "Other",
                "phone_number": "+919820999888",
                "email": "aarav@example.com",
            },
        ).status_code
        == 409
    )


def test_invalid_phone_returns_422():
    res = client.post("/contacts", json={"name": "Bad", "phone_number": "abc123"})
    assert res.status_code == 422


def test_update_and_delete_contact():
    created = client.post(
        "/contacts",
        json={"name": "Elena", "phone_number": "+447700900412"},
    ).json()
    updated = client.put(
        f"/contacts/{created['id']}",
        json={
            "name": "Elena Rostova",
            "phone_number": "+447700900412",
            "email": "elena@example.co.uk",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Elena Rostova"
    assert updated.json()["email"] == "elena@example.co.uk"

    deleted = client.delete(f"/contacts/{created['id']}")
    assert deleted.status_code == 200
    assert client.get(f"/contacts/{created['id']}").status_code == 404
`,
  },
  {
    path: 'backend/Dockerfile',
    group: 'Backend (FastAPI)',
    language: 'dockerfile',
    summary: 'Container image for the FastAPI backend using official Python 3.12 slim.',
    content: `FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
`,
  },

  // -------------------- FRONTEND (VUE 3 + PINIA + AXIOS + VITEST) --------------------
  {
    path: 'frontend/package.json',
    group: 'Frontend (Vue 3)',
    language: 'json',
    summary: 'Vue 3, Pinia, Axios, Vue Router, Vite, and Vitest dependencies.',
    content: `{
  "name": "phonebook-frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite --port 5173",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "axios": "^1.7.9",
    "pinia": "^2.3.0",
    "vue": "^3.5.13",
    "vue-router": "^4.5.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.2.1",
    "@vue/test-utils": "^2.4.6",
    "jsdom": "^25.0.1",
    "typescript": "^5.7.2",
    "vite": "^6.0.5",
    "vitest": "^2.1.8"
  }
}
`,
  },
  {
    path: 'frontend/index.html',
    group: 'Frontend (Vue 3)',
    language: 'html',
    summary: 'HTML entry point for the Vue 3 + Vite application.',
    content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Phonebook</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  },
  {
    path: 'frontend/vite.config.ts',
    group: 'Frontend (Vue 3)',
    language: 'typescript',
    summary: 'Vite + Vue 3 build and Vitest jsdom test configuration.',
    content: `import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
`,
  },
  {
    path: 'frontend/tsconfig.json',
    group: 'Frontend (Vue 3)',
    language: 'json',
    summary: 'TypeScript configuration for the Vue 3 frontend.',
    content: `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "jsx": "preserve",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"]
  },
  "include": ["src/**/*.ts", "src/**/*.vue"]
}
`,
  },
  {
    path: 'frontend/src/main.ts',
    group: 'Frontend (Vue 3)',
    language: 'typescript',
    summary: 'Application bootstrap registering Pinia state management and Vue Router.',
    content: `import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './style.css';

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');
`,
  },
  {
    path: 'frontend/src/router/index.ts',
    group: 'Frontend (Vue 3)',
    language: 'typescript',
    summary: 'Vue Router mapping Contact List, Create Contact, and Contact Detail pages.',
    content: `import { createRouter, createWebHistory } from 'vue-router';
import ContactListView from '../views/ContactListView.vue';
import CreateContactView from '../views/CreateContactView.vue';
import ContactDetailView from '../views/ContactDetailView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'contacts', component: ContactListView },
    { path: '/contacts/new', name: 'contact-create', component: CreateContactView },
    { path: '/contacts/:id', name: 'contact-detail', component: ContactDetailView },
  ],
});

export default router;
`,
  },
  {
    path: 'frontend/src/stores/contacts.ts',
    group: 'Frontend (Vue 3)',
    language: 'typescript',
    summary: 'Pinia store managing contacts, search, pagination, and Axios API requests.',
    content: `import { defineStore } from 'pinia';
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

export interface Contact {
  id: number;
  name: string;
  phone_number: string;
  email: string | null;
  address: string | null;
  created_at: string;
}

export type ContactPayload = Omit<Contact, 'id' | 'created_at'>;

export const useContactsStore = defineStore('contacts', {
  state: () => ({
    items: [] as Contact[],
    current: null as Contact | null,
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    search: '',
    loading: false,
    error: '' as string,
  }),
  actions: {
    async loadContacts(page = this.page) {
      this.loading = true;
      this.error = '';
      try {
        const { data } = await api.get('/contacts', {
          params: {
            search: this.search.trim() || undefined,
            page,
            limit: this.limit,
          },
        });
        this.items = data.items;
        this.total = data.total;
        this.page = data.page;
        this.totalPages = data.total_pages;
      } catch (err: any) {
        this.error = err?.response?.data?.detail || 'Failed to load contacts.';
      } finally {
        this.loading = false;
      }
    },
    async loadContactById(id: number) {
      this.loading = true;
      this.error = '';
      this.current = null;
      try {
        const { data } = await api.get<Contact>(\`/contacts/\${id}\`);
        this.current = data;
        return data;
      } catch (err: any) {
        this.error = err?.response?.data?.detail || 'Contact not found.';
        return null;
      } finally {
        this.loading = false;
      }
    },
    async createContact(payload: ContactPayload) {
      const { data } = await api.post<Contact>('/contacts', payload);
      await this.loadContacts(1);
      return data;
    },
    async updateContact(id: number, payload: ContactPayload) {
      const { data } = await api.put<Contact>(\`/contacts/\${id}\`, payload);
      this.current = data;
      await this.loadContacts(this.page);
      return data;
    },
    async deleteContact(id: number) {
      await api.delete(\`/contacts/\${id}\`);
      this.current = null;
      await this.loadContacts(this.page);
    },
  },
});
`,
  },
  {
    path: 'frontend/src/App.vue',
    group: 'Frontend (Vue 3)',
    language: 'html',
    summary: 'Root layout shell with top navigation and active route view.',
    content: `<template>
  <div class="shell">
    <header class="topbar">
      <div class="topbar-inner">
        <router-link to="/" class="brand">Phonebook</router-link>
        <nav class="nav">
          <router-link to="/">Contacts</router-link>
          <router-link to="/contacts/new" class="btn-primary">New Contact</router-link>
        </nav>
      </div>
    </header>
    <main class="container">
      <router-view />
    </main>
  </div>
</template>
`,
  },
  {
    path: 'frontend/src/views/ContactListView.vue',
    group: 'Frontend (Vue 3)',
    language: 'html',
    summary: 'Contact List page with search, table/card layout toggle, and pagination.',
    content: `<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useContactsStore } from '../stores/contacts';

const store = useContactsStore();
const viewMode = ref<'table' | 'cards'>('table');

onMounted(() => store.loadContacts(1));
watch(
  () => store.search,
  () => store.loadContacts(1),
);
</script>

<template>
  <section>
    <div class="page-head">
      <div>
        <h1>Contacts</h1>
        <p class="muted">{{ store.total }} saved</p>
      </div>
      <div class="toolbar">
        <input
          v-model="store.search"
          type="search"
          placeholder="Search by name or phone number..."
          class="input"
        />
        <div class="segmented" role="group" aria-label="Layout">
          <button
            type="button"
            :class="{ active: viewMode === 'table' }"
            @click="viewMode = 'table'"
          >
            Table
          </button>
          <button
            type="button"
            :class="{ active: viewMode === 'cards' }"
            @click="viewMode = 'cards'"
          >
            Cards
          </button>
        </div>
      </div>
    </div>

    <p v-if="store.error" class="error-box">{{ store.error }}</p>
    <p v-if="store.loading" class="muted">Loading contacts...</p>

    <div v-else-if="store.items.length === 0" class="empty-box">
      <p>No contacts found.</p>
      <router-link to="/contacts/new" class="btn-primary">Add First Contact</router-link>
    </div>

    <div v-else-if="viewMode === 'table'" class="card">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Phone</th>
            <th>Email</th>
            <th>Address</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in store.items" :key="c.id">
            <td>
              <router-link :to="'/contacts/' + c.id" class="link">{{ c.name }}</router-link>
            </td>
            <td class="mono">{{ c.phone_number }}</td>
            <td>{{ c.email || '—' }}</td>
            <td>{{ c.address || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="grid">
      <router-link
        v-for="c in store.items"
        :key="c.id"
        :to="'/contacts/' + c.id"
        class="card contact-card"
      >
        <h3>{{ c.name }}</h3>
        <p class="mono">{{ c.phone_number }}</p>
        <p class="muted">{{ c.email || 'No email' }}</p>
        <p class="muted">{{ c.address || 'No address' }}</p>
      </router-link>
    </div>

    <nav v-if="store.total > 0" class="pagination">
      <button
        type="button"
        class="btn-secondary"
        :disabled="store.page <= 1"
        @click="store.loadContacts(store.page - 1)"
      >
        Previous
      </button>
      <span class="mono muted">Page {{ store.page }} of {{ store.totalPages }}</span>
      <button
        type="button"
        class="btn-secondary"
        :disabled="store.page >= store.totalPages"
        @click="store.loadContacts(store.page + 1)"
      >
        Next
      </button>
    </nav>
  </section>
</template>
`,
  },
  {
    path: 'frontend/src/views/ContactDetailView.vue',
    group: 'Frontend (Vue 3)',
    language: 'html',
    summary: 'Contact Detail page displaying full info with edit and delete controls.',
    content: `<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useContactsStore } from '../stores/contacts';

const route = useRoute();
const router = useRouter();
const store = useContactsStore();

const editing = ref(false);
const error = ref('');
const saving = ref(false);
const phoneRegex = /^\\+?[1-9]\\d{6,14}$/;

const form = reactive({
  name: '',
  phone_number: '',
  email: '',
  address: '',
});

function syncForm() {
  if (!store.current) return;
  form.name = store.current.name;
  form.phone_number = store.current.phone_number;
  form.email = store.current.email || '';
  form.address = store.current.address || '';
}

onMounted(async () => {
  const id = Number(route.params.id);
  if (!Number.isFinite(id)) {
    store.error = 'Invalid contact ID.';
    return;
  }
  await store.loadContactById(id);
  syncForm();
});

async function saveChanges() {
  error.value = '';
  const cleanedPhone = form.phone_number.replace(/[\\s()-]/g, '');
  if (!form.name.trim()) {
    error.value = 'Name is required.';
    return;
  }
  if (!phoneRegex.test(cleanedPhone)) {
    error.value = 'Enter a valid phone number (7-15 digits, e.g., +1234567890).';
    return;
  }

  saving.value = true;
  try {
    await store.updateContact(Number(route.params.id), {
      name: form.name.trim(),
      phone_number: cleanedPhone,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
    });
    editing.value = false;
  } catch (err: any) {
    error.value = err?.response?.data?.detail || 'Failed to update contact.';
  } finally {
    saving.value = false;
  }
}

async function removeContact() {
  if (!store.current) return;
  await store.deleteContact(store.current.id);
  router.push('/');
}
</script>

<template>
  <section>
    <p><router-link to="/" class="link">← Back to Contacts</router-link></p>

    <p v-if="store.loading" class="muted">Loading contact...</p>
    <p v-else-if="store.error" class="error-box">{{ store.error }}</p>

    <div v-else-if="store.current" class="card detail-card">
      <div class="detail-head">
        <div>
          <h1>{{ store.current.name }}</h1>
          <p class="muted mono">ID {{ store.current.id }}</p>
        </div>
        <div v-if="!editing" class="actions">
          <button type="button" class="btn-secondary" @click="editing = true">Edit</button>
          <button type="button" class="btn-danger" @click="removeContact">Delete</button>
        </div>
      </div>

      <p v-if="error" class="error-box">{{ error }}</p>

      <form v-if="editing" class="form" @submit.prevent="saveChanges" novalidate>
        <label>Name * <input v-model="form.name" class="input" required /></label>
        <label>Phone * <input v-model="form.phone_number" class="input mono" required /></label>
        <label>Email <input v-model="form.email" type="email" class="input" /></label>
        <label>Address <textarea v-model="form.address" class="input" rows="3" /></label>
        <div class="actions">
          <button type="submit" class="btn-primary" :disabled="saving">
            {{ saving ? 'Saving...' : 'Save Changes' }}
          </button>
          <button type="button" class="btn-secondary" @click="editing = false; syncForm()">
            Cancel
          </button>
        </div>
      </form>

      <dl v-else class="details">
        <div>
          <dt>Phone number</dt>
          <dd class="mono">{{ store.current.phone_number }}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{{ store.current.email || 'Not provided' }}</dd>
        </div>
        <div>
          <dt>Address</dt>
          <dd>{{ store.current.address || 'Not provided' }}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{{ new Date(store.current.created_at).toLocaleString() }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>
`,
  },
  {
    path: 'frontend/src/views/CreateContactView.vue',
    group: 'Frontend (Vue 3)',
    language: 'html',
    summary: 'Page wrapper hosting CreateContactForm and redirecting on success.',
    content: `<script setup lang="ts">
import { useRouter } from 'vue-router';
import CreateContactForm from '../components/CreateContactForm.vue';

const router = useRouter();
</script>

<template>
  <section>
    <p><router-link to="/" class="link">← Back to Contacts</router-link></p>
    <div class="card detail-card">
      <h1>Create Contact</h1>
      <CreateContactForm @saved="router.push('/')" />
    </div>
  </section>
</template>
`,
  },
  {
    path: 'frontend/src/components/CreateContactForm.vue',
    group: 'Frontend (Vue 3)',
    language: 'html',
    summary: 'Reusable contact creation form with required-field and phone validation.',
    content: `<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useContactsStore } from '../stores/contacts';

const emit = defineEmits<{ saved: [] }>();
const store = useContactsStore();

const form = reactive({ name: '', phone_number: '', email: '', address: '' });
const error = ref('');
const submitting = ref(false);
const phoneRegex = /^\\+?[1-9]\\d{6,14}$/;

async function submit() {
  error.value = '';
  const cleanedPhone = form.phone_number.replace(/[\\s()-]/g, '');
  if (!form.name.trim()) {
    error.value = 'Name is required.';
    return;
  }
  if (!phoneRegex.test(cleanedPhone)) {
    error.value = 'Enter a valid phone number (7-15 digits, e.g., +1234567890).';
    return;
  }

  submitting.value = true;
  try {
    await store.createContact({
      name: form.name.trim(),
      phone_number: cleanedPhone,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
    });
    form.name = '';
    form.phone_number = '';
    form.email = '';
    form.address = '';
    emit('saved');
  } catch (err: any) {
    error.value = err?.response?.data?.detail || 'Failed to save contact.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <form class="form" @submit.prevent="submit" novalidate>
    <label>Name * <input v-model="form.name" name="name" class="input" required /></label>
    <label>
      Phone *
      <input
        v-model="form.phone_number"
        name="phone_number"
        class="input mono"
        placeholder="+1234567890"
        required
      />
    </label>
    <label>
      Email
      <input v-model="form.email" name="email" type="email" class="input" />
    </label>
    <label>
      Address
      <textarea v-model="form.address" name="address" class="input" rows="3" />
    </label>
    <p v-if="error" role="alert" class="error-box">{{ error }}</p>
    <button type="submit" class="btn-primary" :disabled="submitting">
      {{ submitting ? 'Saving...' : 'Save Contact' }}
    </button>
  </form>
</template>
`,
  },
  {
    path: 'frontend/src/style.css',
    group: 'Frontend (Vue 3)',
    language: 'css',
    summary: 'Responsive stylesheet for the Vue 3 Phonebook interface.',
    content: `:root {
  color-scheme: light;
  font-family: system-ui, -apple-system, sans-serif;
  background: #f8f9fb;
  color: #0f172a;
}
* { box-sizing: border-box; }
body { margin: 0; }
.topbar { background: #fff; border-bottom: 1px solid #e5e7eb; }
.topbar-inner { max-width: 1040px; margin: 0 auto; padding: 0 24px; height: 60px; display: flex; align-items: center; justify-content: space-between; }
.brand { font-weight: 700; font-size: 18px; color: #0f172a; text-decoration: none; }
.nav { display: flex; align-items: center; gap: 16px; }
.nav a { text-decoration: none; font-size: 14px; color: #475569; }
.container { max-width: 1040px; margin: 0 auto; padding: 32px 24px; }
.page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 20px; }
h1 { margin: 0 0 4px; font-size: 24px; }
.muted { color: #64748b; font-size: 13px; margin: 0; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.toolbar, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.card { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden; }
.detail-card { padding: 28px; margin-top: 16px; max-width: 680px; }
.detail-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 20px; }
.input { width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: #fff; }
.form { display: flex; flex-direction: column; gap: 14px; margin-top: 16px; }
.form label { display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 500; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 12px 16px; border-bottom: 1px solid #e5e7eb; font-size: 14px; }
th { background: #f8fafc; color: #475569; font-size: 12px; font-weight: 600; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.contact-card { padding: 18px; text-decoration: none; color: inherit; display: flex; flex-direction: column; gap: 6px; }
.contact-card h3 { margin: 0; font-size: 15px; }
.details div { display: grid; grid-template-columns: 140px 1fr; padding: 12px 0; border-top: 1px solid #f1f5f9; }
.details dt { color: #64748b; font-size: 13px; }
.details dd { margin: 0; font-size: 14px; }
.btn-primary, .btn-secondary, .btn-danger { padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; border: 1px solid transparent; text-decoration: none; }
.btn-primary { background: #1d4ed8; color: #fff; }
.btn-secondary { background: #fff; color: #334155; border-color: #cbd5e1; }
.btn-danger { background: #fff; color: #b91c1c; border-color: #fecaca; }
.btn-secondary:disabled { opacity: 0.45; cursor: not-allowed; }
.segmented { display: inline-flex; background: #e2e8f0; padding: 2px; border-radius: 8px; }
.segmented button { border: 0; background: transparent; padding: 6px 12px; font-size: 12px; font-weight: 600; border-radius: 6px; cursor: pointer; }
.segmented button.active { background: #fff; color: #0f172a; }
.error-box { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; padding: 10px 14px; border-radius: 8px; font-size: 13px; }
.empty-box { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 48px 24px; text-align: center; }
.pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 16px; }
.link { color: #1d4ed8; text-decoration: none; font-weight: 500; }
`,
  },
  {
    path: 'frontend/src/tests/CreateContactForm.spec.ts',
    group: 'Frontend (Vue 3)',
    language: 'typescript',
    summary: 'Vitest unit tests verifying required fields and phone validation.',
    content: `import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CreateContactForm from '../components/CreateContactForm.vue';

describe('CreateContactForm', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('shows validation error when name is empty', async () => {
    const wrapper = mount(CreateContactForm);
    await wrapper.find('input[name="phone_number"]').setValue('+14155550199');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('Name is required.');
  });

  it('shows validation error for invalid phone number', async () => {
    const wrapper = mount(CreateContactForm);
    await wrapper.find('input[name="name"]').setValue('Maya Lin');
    await wrapper.find('input[name="phone_number"]').setValue('not-a-phone');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('valid phone number');
  });
});
`,
  },
  {
    path: 'frontend/nginx.conf',
    group: 'Frontend (Vue 3)',
    language: 'nginx',
    summary: 'Nginx config serving the Vue 3 SPA and reverse-proxying /api/ to FastAPI for single-URL demos (including Cloudflare Tunnel).',
    content: `server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass http://backend:8000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /openapi.json {
        proxy_pass http://backend:8000/openapi.json;
        proxy_set_header Host $host;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
`,
  },
  {
    path: 'frontend/Dockerfile',
    group: 'Frontend (Vue 3)',
    language: 'dockerfile',
    summary: 'Multi-stage Node.js 22 build served by Nginx with SPA routing support.',
    content: `FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`,
  },

  // -------------------- DOCKER & CI/CD --------------------
  {
    path: 'docker-compose.yml',
    group: 'Docker & CI/CD',
    language: 'yaml',
    summary: 'Multi-service Docker Compose linking PostgreSQL, FastAPI, and Vue 3.',
    content: `services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: \${POSTGRES_DB:-phonebook}
      POSTGRES_USER: \${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-postgres}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-postgres} -d \${POSTGRES_DB:-phonebook}"]
      interval: 5s
      timeout: 5s
      retries: 10

  backend:
    build: ./backend
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      DATABASE_URL: postgresql://\${POSTGRES_USER:-postgres}:\${POSTGRES_PASSWORD:-postgres}@db:5432/\${POSTGRES_DB:-phonebook}
      CORS_ORIGINS: http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173
    ports:
      - "8000:8000"

  frontend:
    build:
      context: ./frontend
      args:
        VITE_API_URL: \${VITE_API_URL:-/api}
    restart: unless-stopped
    depends_on:
      - backend
    ports:
      - "8080:80"

volumes:
  pgdata:
`,
  },
  {
    path: '.env.example',
    group: 'Docker & CI/CD',
    language: 'text',
    summary: 'Environment variables template for PostgreSQL credentials and API URL.',
    content: `POSTGRES_DB=phonebook
POSTGRES_USER=postgres
POSTGRES_PASSWORD=replace_with_strong_password
VITE_API_URL=/api
`,
  },
  {
    path: '.gitignore',
    group: 'Docker & CI/CD',
    language: 'text',
    summary: 'Prevents committing .env secrets, virtual environments, node_modules, dist, and test DB files.',
    content: `.env
.venv/
__pycache__/
*.py[cod]
.pytest_cache/
test_phonebook.db
node_modules/
dist/
.DS_Store
`,
  },
  {
    path: '.github/workflows/ci.yml',
    group: 'Docker & CI/CD',
    language: 'yaml',
    summary: 'GitHub Actions workflow running pytest, vitest, frontend build, and Docker check.',
    content: `name: Phonebook CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: pip install -r backend/requirements.txt
      - working-directory: backend
        run: pytest

  frontend-tests-and-build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - working-directory: frontend
        run: npm install --no-audit --no-fund && npm test && npm run build

  docker-verify:
    runs-on: ubuntu-latest
    needs: [backend-tests, frontend-tests-and-build]
    steps:
      - uses: actions/checkout@v4
      - run: docker compose config
      - run: docker compose build
`,
  },

  // -------------------- DOCUMENTATION --------------------
  {
    path: 'README.md',
    group: 'Documentation',
    language: 'markdown',
    summary: 'Complete setup, Docker Compose run, cURL testing, and unit test instructions.',
    content: `# Phonebook Application

Full-stack phonebook application built with **FastAPI + SQLAlchemy + PostgreSQL**, **Vue 3 + Pinia + Axios**, and **Docker Compose**.

## Project Structure

- \`backend/\` — FastAPI REST API, SQLAlchemy ORM models, Pydantic validation, pytest suite, Dockerfile
- \`frontend/\` — Vue 3 + Vite + Pinia + Axios + Vue Router UI, Vitest suite, Nginx config, Dockerfile
- \`docker-compose.yml\` — Multi-container setup linking PostgreSQL, backend, and frontend
- \`.github/workflows/ci.yml\` — Automated CI workflow
- \`KNOWLEDGE_DOC.md\` — Progressive Knowledge Bytes walkthrough of the architecture and code

## 1. Local Development Setup (Without Docker)

### Backend
\`\`\`bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/phonebook"
uvicorn app.main:app --reload --port 8000
\`\`\`

### Frontend
\`\`\`bash
cd frontend
npm install
npm run dev
\`\`\`

## 2. Run Locally Using Docker

1. Copy the environment template:
   \`\`\`bash
   cp .env.example .env
   \`\`\`
2. Update \`POSTGRES_PASSWORD\` in \`.env\`, then build and start all services:
   \`\`\`bash
   docker compose up --build
   \`\`\`
3. Open:
   - Frontend: http://localhost:8080
   - Backend API docs (Swagger UI): http://localhost:8000/docs

## 3. Test the Application

### cURL Smoke Tests
\`\`\`bash
# Create a contact
curl -X POST http://localhost:8000/contacts \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Maya Lin","phone_number":"+14155550148","email":"maya@example.com","address":"742 Valencia St"}'

# List contacts with search and pagination
curl "http://localhost:8000/contacts?search=Maya&page=1&limit=10"

# Get a specific contact
curl http://localhost:8000/contacts/1

# Update a contact
curl -X PUT http://localhost:8000/contacts/1 \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Maya Lin","phone_number":"+14155550148","email":"maya.lin@example.com"}'

# Delete a contact
curl -X DELETE http://localhost:8000/contacts/1
\`\`\`

### Automated Unit Tests
\`\`\`bash
# Backend (pytest)
cd backend && pytest

# Frontend (vitest)
cd frontend && npm test
\`\`\`

## 4. Share a Live Demo with Cloudflare Tunnel

Because Nginx reverse-proxies \`/api/\` directly to the FastAPI container, a **single** Cloudflare Tunnel exposes both the Vue 3 frontend and the PostgreSQL-backed API over one HTTPS link (with no CORS or mixed-content errors).

1. Start the Docker stack:
   \`\`\`bash
   docker compose up --build -d
   \`\`\`
2. Install \`cloudflared\`:
   - **macOS:** \`brew install cloudflared\`
   - **Windows:** \`winget install --id Cloudflare.cloudflared\`
   - **Linux:** see https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
3. Start a free quick tunnel (no Cloudflare account required):
   \`\`\`bash
   cloudflared tunnel --url http://127.0.0.1:8080
   \`\`\`
   *(Using \`127.0.0.1\` avoids 502 Bad Gateway errors when \`localhost\` resolves to IPv6 \`::1\`.)*
4. Copy the generated \`https://*.trycloudflare.com\` URL shown in the terminal and share it for your live demo:
   - App: \`https://<your-url>.trycloudflare.com\`
   - API docs: \`https://<your-url>.trycloudflare.com/api/docs\`
   - Contacts endpoint: \`https://<your-url>.trycloudflare.com/api/contacts\`
5. Keep the terminal running during your demo, and press \`Ctrl+C\` afterward to close the tunnel.

## 5. Knowledge Doc

For a bite-sized, progressive walkthrough of how each part of this Phonebook app works (database model, validation, search/pagination, duplicate handling, Pinia store, Docker Compose, Nginx proxy, and isolated tests), read **[KNOWLEDGE_DOC.md](./KNOWLEDGE_DOC.md)**.
`,
  },
  {
    path: 'KNOWLEDGE_DOC.md',
    group: 'Documentation',
    language: 'markdown',
    summary: 'Progressive Knowledge Bytes walkthrough covering the backend, frontend, Docker, Nginx, and tests.',
    content: knowledgeDocContent,
  },
];
