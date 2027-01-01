# AgroFlow Enterprise Approval Management System

A centralized workflow platform for Phase 1: IOU Management, Petty Cash Management, Procurement Process Management and common approvals.

## Project structure

- [Frontend](frontend/agroflow-frontend/README.md): Angular 20, TypeScript, Angular Material, SCSS and RxJS.
- [Backend implementation guide](docs/BACKEND_IMPLEMENTATION.md): Java 21, Spring Boot, Spring Security, JWT, REST, JPA/Hibernate and PostgreSQL; implementation order and API contract.
- Existing backend foundation is maintained separately in `feature/backend-integration`.

The frontend uses actual server endpoints; there is no fake authentication or demo data. Implement the backend contract before expecting sign-in and business workflows to function.

## Development team
- Amali Jayathissa
- Sawani Ayodha


## Account access (frontend refresh)

- Sign in: `http://localhost:4200/login`
- Sign up: `http://localhost:4200/signup`
- Signup submits a real registration request to `POST /api/auth/register`; it does not activate an account locally. Administrator approval and email verification are part of the backend integration plan.
- The refreshed UI uses the same Angular/TypeScript/Material stack and role-based routes. Real sign-in, signup and workspace data require the corresponding backend APIs. See [backend implementation guide](docs/BACKEND_IMPLEMENTATION.md).
