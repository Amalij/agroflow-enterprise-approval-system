# AgroFlow Phase 1 — Frontend

Angular 20, TypeScript, Angular Material, SCSS, RxJS. This application implements the Phase 1 UI for IOU, petty cash, procurement and the reusable approval workflow.

## Local development (Windows PowerShell)

Install Node.js 22 LTS (22.12 or later) and Git. From the repository:

```powershell
cd frontend/agroflow-frontend
npm ci
npm start
```

Open http://localhost:4200. The Angular development server forwards relative `/api` requests to `http://localhost:8080` using `proxy.conf.json`. The real Spring Boot backend must be running and implementing the contract in [Backend implementation guide](../../docs/BACKEND_IMPLEMENTATION.md). No demo account, mock sign-in, sample records, or client-only financial transactions are included. Until the backend is ready, sign-in and data requests will report an unavailable service.

## Production build

```powershell
npm run build
```

Compiled application: `dist/agroflow-frontend/browser`. Deploy this directory behind an HTTPS web server that serves the Angular SPA and forwards `/api/` to Spring Boot. Do not use the Angular development server in production. Fonts/icons are installed locally via npm. The Dockerfile and nginx.conf provide a production container configuration; the backend must be accessible as `backend:8080` on its Docker network.

## Source structure

- `src/app/features/auth`: real session restoration, authentication, route guards.
- `src/app/layout`: responsive application shell and role-based navigation.
- `src/app/features/pages`: dashboard, request forms, detailed approval timelines and lists.
- `src/app/features/operations`: operational workspaces for cash issues, settlements, supplier/quotation selection, POs, receipts and invoices.
- `src/app/features/administration`: administration pages, approval rule configuration, settings and audit log.
- `src/app/features/*/models` and `services`: TypeScript DTOs and HTTP contract.
- `src/app/features/reports`: date/department/status/employee filters and file export.

All business functions depend on backend confirmation. Frontend guards and validators are convenience controls only and must be repeated/enforced server-side.
