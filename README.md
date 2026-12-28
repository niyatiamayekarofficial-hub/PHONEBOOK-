# Phonebook Application

A full-stack contact management app with custom email/password authentication, PostgreSQL persistence, search, pagination, A–Z filtering, seasonal themes, and a downloadable Python (FastAPI) + Vue 3 + Docker Assignment Kit.

## Knowledge Doc

For a progressive, bite-sized walkthrough of how each part of the Phonebook architecture works (database model, validation, search/pagination, duplicate handling, frontend state, Docker Compose, Nginx reverse proxy, and isolated testing), see **[KNOWLEDGE_DOC.md](./KNOWLEDGE_DOC.md)**.

## Features

- **Contacts management**: Add, view, edit, and delete contacts with phone, email, and address validation
- **Search & browsing**: Live search, pagination, A–Z quick filter, and table/card views
- **Custom authentication**: Email/password sign in and account creation with hashed passwords and PostgreSQL-backed sessions
- **Seasonal themes**: Switchable light/dark themes with subtle animated seasonal backgrounds
- **Assignment Kit**: Built-in viewer and ZIP download (`phonebook-assignment.zip`) containing the FastAPI + SQLAlchemy + PostgreSQL + Vue 3 + Pinia + Axios + Docker Compose + Nginx + CI/CD project

## Project Structure

- `server.ts` — Express server and REST API (`/api/auth/*`, `/api/contacts/*`)
- `src/` — React + TypeScript + Tailwind CSS frontend
  - `src/db/` — PostgreSQL schema (`users`, `sessions`, `contacts`) and query helpers
  - `src/lib/` — Auth, API client, password hashing, and theme utilities
  - `src/components/` — UI views including the contact manager, sign-in screen, theme switcher, and Assignment Kit viewer
  - `src/data/assignmentKit.ts` — Source files bundled into the downloadable Assignment Kit ZIP
- `KNOWLEDGE_DOC.md` — Knowledge Bytes technical walkthrough

## Local Scripts

```bash
npm install     # Install dependencies
npm run dev     # Start the Express + Vite development server on port 3000
npm run lint    # Type-check with TypeScript
npm run build   # Build the production bundle
```

Set the required environment variables using `.env.example` as a reference before running locally.
