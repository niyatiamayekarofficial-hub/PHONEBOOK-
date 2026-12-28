# Phonebook Application — Knowledge Bytes

A progressive, bite-sized walkthrough of the **Phonebook Assignment** (`FastAPI + SQLAlchemy + PostgreSQL + Vue 3 + Pinia + Axios + Docker Compose`) written using the exact **Knowledge Bytes** format and rules from `knowledge-bytes-prompt.pdf`.

---

### Byte 1: Defining the Contact Record (Database Model)
**Builds on:** None — starting point

**In plain terms:**
Before an app can save or search contacts, it needs a blueprint describing what a single contact looks like in the database. Here, we use an **ORM** (Object-Relational Mapper — a library that lets Python classes represent database tables) called **SQLAlchemy** so we can work with Python objects instead of writing raw SQL table definitions everywhere.

**The code:**
```python
class Contact(Base):
    __tablename__ = "contacts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=False, index=True)
    phone_number = Column(String(32), nullable=False, unique=True, index=True)
    email = Column(String(255), nullable=True, unique=True)
    address = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
```

**What's happening:**
Each class attribute becomes a column in PostgreSQL's `contacts` table. `primary_key=True` with `autoincrement=True` gives every contact a unique ID number automatically. `unique=True` on `phone_number` and `email` tells PostgreSQL itself to block duplicates, while `index=True` speeds up lookups and search. `server_default=func.now()` lets the database stamp the creation time automatically even if the caller doesn't send one.

**Why it matters:**
Database-level constraints guarantee data stays clean and duplicate-free even if two users try to save the same phone number at the exact same millisecond.

---

### Byte 2: Connecting Python to PostgreSQL
**Builds on:** Byte 1

**In plain terms:**
Your Python code needs a doorway to talk to the PostgreSQL database without leaking open connections. This snippet reads the database address from an environment variable and hands each web request its own short-lived database session, closing it automatically when the request finishes.

**The code:**
```python
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/phonebook",
)
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

**What's happening:**
`create_engine` builds a reusable pool of database connections; `pool_pre_ping=True` checks that a connection is still alive before using it (helpful when databases restart inside Docker). `get_db()` is a **generator dependency** used by FastAPI: it opens a session, pauses (`yield`) while the route runs, and always hits `finally: db.close()` afterward—even if an error occurred.

**Why it matters:**
Without `DATABASE_URL` as an environment variable, moving between your laptop, Docker, and tests would require editing code. Without `db.close()`, the app would quickly exhaust PostgreSQL's connection limit and hang.

---

### Byte 3: Cleaning and Validating Incoming Data (Schemas)
**Builds on:** Byte 1

**In plain terms:**
Never trust raw data arriving from a browser form or API client—someone might type spaces around a name, send an empty string for an email, or type `"abc123"` as a phone number. **Pydantic schemas** act as a bouncer at the door, normalizing good inputs and rejecting bad ones before they ever touch the database.

**The code:**
```python
PHONE_PATTERN = re.compile(r"^\+?[1-9]\d{6,14}$")

def normalize_phone(value: str) -> str:
    trimmed = value.strip()
    has_plus = trimmed.startswith("+")
    digits = re.sub(r"\D", "", trimmed)
    return f"+{digits}" if has_plus else digits
```

```python
@field_validator("email", mode="before")
@classmethod
def empty_email_to_none(cls, v):
    if isinstance(v, str):
        stripped = v.strip().lower()
        return stripped if stripped else None
    return v
```

**What's happening:**
`normalize_phone` strips formatting symbols like spaces, dashes, and parentheses so `"+1 (415) 555-0148"` becomes `"+14155550148"`, then `PHONE_PATTERN` checks it has 7–15 digits and doesn't start with `0` (matching the international **E.164** format). Meanwhile, `empty_email_to_none` turns blank form submissions (`""`) into `None` (`NULL` in SQL).

**Why it matters:**
Converting empty strings to `NULL` is a classic gotcha: PostgreSQL allows multiple `NULL` values in a `UNIQUE` column, but only **one** empty string `""`. Without that validator, saving a second contact with no email would fail as a duplicate.

---

### Byte 4: Listing Contacts with Search and Pagination
**Builds on:** Bytes 1, 2, and 3

**In plain terms:**
Returning thousands of contacts in one giant response slows down both the server and the browser. This endpoint lets callers filter by a search term and request just one "page" of results at a time, along with metadata so the UI knows how many pages exist.

**The code:**
```python
@app.get("/contacts", response_model=PaginatedContacts)
def list_contacts(
    search: Optional[str] = Query(default=None),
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
        items=items, total=total, page=page, limit=limit, total_pages=total_pages
    )
```

**What's happening:**
`ilike` performs a case-insensitive pattern match (`%term%` means "contains anywhere") using **parameterized queries**, which protects against SQL injection. Sorting by `(name, id)` guarantees stable ordering when two people share the same name. `offset` skips earlier pages, `limit` caps the slice, and `max(1, ...)` prevents `total_pages` from ever being `0` on an empty phonebook.

**Why it matters:**
Search and pagination keep the app responsive as the contact list grows and give the frontend exact counts (`total`, `total_pages`) to enable or disable Next/Previous buttons cleanly.

---

### Byte 5: Creating Contacts and Handling Duplicates Gracefully
**Builds on:** Bytes 1, 2, and 3

**In plain terms:**
When a user saves a contact whose phone number or email is already stored, PostgreSQL raises a low-level error. Instead of crashing with a confusing `500 Internal Server Error`, this route rolls back the failed transaction and returns a clear `409 Conflict` message explaining which field collided.

**The code:**
```python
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
```

**What's happening:**
`payload.model_dump()` unpacks the validated Pydantic fields into a new `Contact` object. `db.commit()` writes it to PostgreSQL, and `db.refresh(contact)` reloads the row so the response includes the database-generated `id` and `created_at`. If a unique constraint triggers `IntegrityError`, `db.rollback()` resets the broken session and translates the error into an HTTP `409`.

**Why it matters:**
This follows HTTP semantics cleanly (`201 Created` on success, `409 Conflict` on duplicates, `422 Unprocessable Entity` on invalid format) so the frontend can display human-friendly feedback instead of a generic crash.

---

### Byte 6: Centralizing Frontend State & API Calls (Pinia Store)
**Builds on:** Bytes 4 and 5

**In plain terms:**
Instead of making every Vue page fetch data directly and copy the same loading/error variables, we place all contact data and API requests inside one shared **Pinia store** (Vue's state management library). Think of it as the frontend's central notebook that every page reads from and updates.

**The code:**
```ts
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

export const useContactsStore = defineStore('contacts', {
  state: () => ({
    items: [] as Contact[],
    current: null as Contact | null,
    total: 0, page: 1, limit: 10, totalPages: 1,
    search: '', loading: false, error: '',
  }),
  actions: {
    async loadContacts(page = this.page) {
      this.loading = true; this.error = '';
      try {
        const { data } = await api.get('/contacts', {
          params: { search: this.search.trim() || undefined, page, limit: this.limit },
        });
        this.items = data.items; this.total = data.total;
        this.page = data.page; this.totalPages = data.total_pages;
      } catch (err: any) {
        this.error = err?.response?.data?.detail || 'Failed to load contacts.';
      } finally {
        this.loading = false;
      }
    },
  },
});
```

**What's happening:**
`axios.create` sets a single base URL (`/api`), which works seamlessly in both local Vite dev mode and inside Docker/Nginx. Sending `undefined` when `search` is blank tells Axios to omit the parameter entirely so URLs stay clean. After any create, update, or delete, the store reloads the contact list so the UI stays in sync with PostgreSQL.

**Why it matters:**
Centralizing API logic means if a URL or error format ever changes, you fix it in one place instead of hunting across every Vue component.

---

### Byte 7: Client-Side Validation & Server Error Display
**Builds on:** Bytes 3 and 6

**In plain terms:**
Even though the backend validates every request, checking forms right in the browser saves users an unnecessary round-trip and gives instant feedback. Here, the Vue form checks required fields and phone format before calling the API, while still catching server-side errors like duplicate phone numbers (`409`).

**The code:**
```ts
const cleanedPhone = form.phone_number.replace(/[\s()-]/g, '');
if (!form.name.trim()) {
  error.value = 'Name is required.';
  return;
}
if (!phoneRegex.test(cleanedPhone)) {
  error.value = 'Enter a valid phone number (7-15 digits, e.g., +1234567890).';
  return;
}

try {
  await store.createContact({
    name: form.name.trim(),
    phone_number: cleanedPhone,
    email: form.email.trim() || null,
    address: form.address.trim() || null,
  });
  emit('saved');
} catch (err: any) {
  error.value = err?.response?.data?.detail || 'Failed to save contact.';
}
```

**What's happening:**
The form uses `novalidate` on `<form>` to turn off inconsistent browser popup bubbles so our clear inline `role="alert"` message always displays instead. It normalizes phone input the same way as the backend, converts blank optional fields to `null`, and falls back to the backend's `detail` string if saving fails.

**Why it matters:**
Matching validation rules on both sides gives users fast feedback in the UI while keeping the backend authoritative against direct API calls (`curl` or Postman).

---

### Byte 8: Wiring Three Containers Together with Docker Compose
**Builds on:** Bytes 2 and 6

**In plain terms:**
Running PostgreSQL, FastAPI, and Vue separately means installing Python, Node, and Postgres on every computer that tests the project. **Docker Compose** describes all three services in one file so one command starts the entire stack with reliable startup ordering and saved data.

**The code:**
```yaml
services:
  db:
    image: postgres:16-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-postgres} -d ${POSTGRES_DB:-phonebook}"]
      interval: 5s
      retries: 10

  backend:
    build: ./backend
    depends_on:
      db:
        condition: service_healthy
    environment:
      DATABASE_URL: postgresql://${POSTGRES_USER:-postgres}:${POSTGRES_PASSWORD:-postgres}@db:5432/${POSTGRES_DB:-phonebook}

  frontend:
    build: ./frontend
    depends_on: [backend]
    ports: ["8080:80"]
```

**What's happening:**
Inside Docker's private network, containers find each other by **service name**—that's why the backend connects to `@db:5432` instead of `@localhost:5432`. The `healthcheck` + `condition: service_healthy` waits until PostgreSQL actually accepts queries before launching FastAPI, avoiding startup crashes. The named volume `pgdata` keeps contacts safe even if you restart or rebuild containers.

**Why it matters:**
Without `depends_on: service_healthy` or `pgdata`, the backend could crash on boot during race conditions and every container restart would wipe out all saved contacts.

---

### Byte 9: Reverse-Proxying `/api/` with Nginx (Single URL & Cloudflare Tunnel)
**Builds on:** Bytes 6 and 8

**In plain terms:**
Web browsers enforce strict security rules (**CORS**) when a frontend on one port/domain tries to call a backend on another. Nginx solves this by serving the Vue app AND silently forwarding any `/api/...` request to the FastAPI container behind the scenes, making the whole app appear under one single URL.

**The code:**
```nginx
location /api/ {
    proxy_pass http://backend:8000/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

**What's happening:**
The trailing slash on `http://backend:8000/` strips the `/api` prefix automatically, so a browser request to `/api/contacts` hits FastAPI's `/contacts` route. For everything else, `try_files ... /index.html` ensures refreshing deep Vue Router URLs like `/contacts/5` loads the app instead of returning a `404` page.

**Why it matters:**
This single-URL design lets you point **Cloudflare Tunnel** at just one port (`http://127.0.0.1:8080`) with zero CORS errors and zero mixed-content HTTPS issues.

---

### Byte 10: Edge Case — Safe Unit Testing with an Isolated Database
**Builds on:** Bytes 1, 2, and 5

**In plain terms:**
Automated tests should never accidentally delete or pollute your real contacts. By overriding `DATABASE_URL` to a temporary SQLite file *before* importing the app and resetting tables before each test, every test starts from a guaranteed clean slate.

**The code:**
```python
os.environ["DATABASE_URL"] = "sqlite:///./test_phonebook.db"

from app.database import Base, engine
from app.main import app

@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
```

**What's happening:**
Setting `os.environ["DATABASE_URL"]` before importing `app.database` ensures SQLAlchemy connects to the throwaway test DB instead of PostgreSQL. The `autouse=True` pytest fixture wipes and recreates the `contacts` table before every test function, guaranteeing test #2 can never fail because of leftover rows from test #1.

**Why it matters:**
Fast, repeatable, isolated tests mean GitHub Actions CI can verify CRUD logic, validation (`422`), search, pagination, and duplicate handling (`409`) on every push without needing a running Postgres server.

---

## Putting It Together

Every user click flows cleanly from the browser down to PostgreSQL and back. A user submits a validated form in **Vue 3** (Byte 7), which calls the shared **Pinia + Axios store** (Byte 6) at `/api/contacts`. **Nginx** (Byte 9) forwards that request inside the **Docker Compose** network (Byte 8) to **FastAPI**, where **Pydantic** cleans and checks the fields (Byte 3) before **SQLAlchemy** opens a short-lived session (Byte 2) to read or write the constrained `contacts` table (Byte 1). Errors like duplicates turn cleanly into `409` responses (Byte 5), lists come back searched and paged (Byte 4), and **pytest** verifies every edge case against a fresh throwaway database (Byte 10).
