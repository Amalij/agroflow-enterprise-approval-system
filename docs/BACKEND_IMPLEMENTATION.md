# AgroFlow Phase 1 — Backend implementation and integration guide

## 1. Scope and baseline

This guide reconciles the provided Phase 1 approval process document, requirement analysis and enterprise developer documentation. Phase 1 is IOU, Petty Cash, Procurement, and their shared approval workflow, notifications, attachments, administration, dashboards and reports. HR, leave, overtime, project/budget management, ERP/SSO integrations, multi-company/branch and advanced parallel/escalation workflows are later-phase requirements, not part of this frontend release.

The previous backend is in `feature/backend-integration`. It already contains a Java 21 Maven Spring Boot project, PostgreSQL settings, departments CRUD, health and global exception handling. It currently uses HTTP Basic authentication with CSRF disabled; this does not satisfy the new session contract. It also specifies Spring Boot 4.1.1, whereas the enterprise developer document specifies Spring Boot 3. Align the backend to a supported Spring Boot 3.x release approved by the project supervisor, or explicitly approve 4.x and adapt API dependencies. Do not overwrite or silently downgrade that branch. Start a new integrated backend branch from the finished frontend and merge the existing backend foundation.

## 2. Development stack and setup

- Angular 20 / TypeScript / Angular Material / SCSS / RxJS
- Java 21 LTS, Maven wrapper, Spring Boot 3.x (subject to version agreement), Spring Web, Spring Data JPA, Spring Security, Validation
- Spring Security OAuth2 Resource Server / JWT support (Nimbus JOSE); Spring Security BCrypt/Argon2 password encoder; Flyway PostgreSQL migrations; springdoc OpenAPI compatible with the chosen Spring Boot major; PostgreSQL 15+
- Production: Nginx, Docker, HTTPS, persistent private attachment storage, automated database backups. Avoid logging secrets.

On Windows PowerShell once this frontend branch is checked out:

```powershell
git fetch origin
git switch feature/phase1-frontend
git pull --ff-only
git switch -c feature/phase1-backend
git merge origin/feature/backend-integration
# Resolve any root README/.gitignore conflicts without deleting either module.
java -version
cd backend
.\mvnw.cmd -version
```

Create a local database (Docker Desktop example; avoid real credentials in Git):

```powershell
docker volume create agroflow-postgres-data
$env:DB_PASSWORD = Read-Host "Local PostgreSQL password"
docker run -d --name agroflow-postgres -p 127.0.0.1:5432:5432 -e POSTGRES_DB=agroflow_db -e POSTGRES_USER=agroflow_user -e "POSTGRES_PASSWORD=$env:DB_PASSWORD" -v agroflow-postgres-data:/var/lib/postgresql/data postgres:15
$env:DB_URL = "jdbc:postgresql://localhost:5432/agroflow_db"
$env:DB_USERNAME = "agroflow_user"
$env:SERVER_PORT = "8080"
.\mvnw.cmd spring-boot:run
```

Alternatively, use a locally installed PostgreSQL server and pgAdmin. Connect as the database administrator, create role `agroflow_user` with LOGIN and a strong local password, then create database `agroflow_db` owned by that role. Set the same DB_URL, DB_USERNAME, DB_PASSWORD, SERVER_PORT values; start Spring Boot from the backend directory. For the existing HTTP Basic foundation only, also set APP_ADMIN_PASSWORD to a unique local password and run `Invoke-RestMethod http://localhost:8080/api/health` in another terminal. The foundation's existing ddl-auto=update and SQL initialization are temporary; replace them with migrations before building domain modules.

Configure datasource URL, username and password using environment variables; set Hibernate `ddl-auto=validate` and Flyway migrations; do not use Hibernate auto-update in production. Use an ignored .env.example template for local settings and a secret store in deployment. Configure multipart max file size 20 MB, maximum request size slightly over 100 MB, and storage quota. Start the frontend independently via `npm ci` then `npm start` in frontend/agroflow-frontend. Client requests use /api via the dev proxy and production same-origin reverse proxy.

## 3. Package structure and implementation order

Under `backend/src/main/java/com/agroflow/agroflow_backend/`, keep the existing department package. Implement a modular monolith with each package separated into controller, dto, entity, repository, service, validation and mapping as appropriate.

1. **common/config/security**: error contract, migrations, JWT issuance/verification, CSRF, cookie management, API authorization, authenticated principal.
2. **organization/identity**: department, user, role, permission, user-role/permission relation, admin-created user invitation and password setup.
3. **request/workflow**: common request entity, configurable rule definitions, immutable workflow instances and approval steps/actions; generate references; one transactional submit/approve/return/reject/cancel service.
4. **attachment/audit/notification**: authorized private attachments, immutable event history and in-app notifications, transactionally generated on state changes.
5. **iou/pettycash**: request module payloads, cash issue, settlement expense + receipts, unused cash, finance verification.
6. **procurement**: purchase items, suppliers, quotations, selection justification, purchase approval, purchase order items, receiving, invoice and finance verification.
7. **dashboard/report/admin**: role-scoped queries, aggregation, workflow config, settings, audit logs, Excel/PDF export.
8. **integration**: OpenAPI, REST integration tests including negative authorization cases, concurrency, financial reconciliation, upload security, UI end-to-end checks with real database and accounts, deployment.

For money use Java BigDecimal and PostgreSQL numeric(19,2), NOT double. Server recomputes totals, does not trust the client. Use reference/id uniqueness and transactional row locking or @Version (optimistic locking). Use Instant/UTC for events, LocalDate for required dates. Return ISO dates and stable API enum display values. Keep controllers thin; authorization and transitions belong to the service/domain layer.

## 4. PostgreSQL schema blueprint

Create numbered Flyway SQL migrations in `src/main/resources/db/migration/`.

| Entity/table | Essential columns / links |
|---|---|
| departments | id, code unique, name, description, active |
| users | id, normalized email unique, full_name, password_hash, department_id FK, active, manager/supervisor user FK |
| roles / permissions / user_roles / role_permissions | unique role and permission codes; many-to-many relationships; one active primary role in current UI |
| approval_workflows / approval_rules | version, request_type, department or wildcard, ordered level, minimum_amount, maximum_amount, approver_role, active |
| approval_requests | internal id, reference unique, owner_user_id FK, department_id FK, type, title, description, amount, currency, status, processing_stage, required_date, version, created_at, submitted_at |
| approval_steps | request_id FK, rule version, level, assigned_user_id FK, state, due/acted timestamps |
| approval_actions | request_id FK, step_id FK, actor_id FK, action, comment, previous/new status and stage, created_at |
| iou_requests / iou_settlements | request_id unique FK, purpose, notes; settlement actual/returned amount, expenditure date, verification state |
| petty_cash_requests / petty_cash_expenses | request_id unique FK, purpose, expense_category, required date; expense actual/returned amount, verification |
| cash_issues | request_id FK unique per approved disbursement, amount, reference, issued_by, issued_at |
| procurement_requests / procurement_items | request_id unique FK; category, justification; item name, description, quantity, estimated unit price; derived total |
| suppliers / supplier_quotations / quotation_items | supplier metadata and active state, request_id, supplier_id, quoted totals/lines, expiry, selection rationale |
| purchase_orders / purchase_order_items | unique PO reference, selected quotation, status, delivery address/date, item ordered quantity and actual price |
| goods_receipts / goods_receipt_items | PO id, received dates, delivery note, each PO item and quantity; cumulative receiving |
| invoices | PO id, supplier invoice number, amount, currency, submitted/verified by, state; unique supplier + invoice no |
| attachments | entity/request link, category, original filename, MIME, size, storage key/checksum, uploader_id, created_at |
| comments / notifications / audit_logs | request link, actor/recipient, prior/new state, timestamps, unread state and IP (where justified) |
| settings | organization, base currency, reference format, notification policy |

Use foreign keys, unique constraints, amount/quantity check constraints, indexes on request owner/department/status/date, current pending assignee, notifications recipient/read status and audit timestamps. Never hard-delete a business record or department with historical references: deactivate/archive instead. Reference numbers such as IOU-YYYY-00001, PC-YYYY-00001, PR-YYYY-00001 and PO-YYYY-00001 are generated by transaction-safe sequences, not client-side counts. Use PostgreSQL test containers for integration; H2 is not a substitute for PostgreSQL-specific migration validation.

## 5. Real authentication and authorization

The frontend uses same-origin HttpOnly JWT cookies (not localStorage, not JavaScript-readable bearer tokens) and Angular XSRF:

| Method/path | Request / response |
|---|---|
| GET /api/auth/csrf | public, issue readable CSRF cookie XSRF-TOKEN; 204 |
| POST /api/auth/register | Public, CSRF protected. JSON {displayName,email,password}; normalize email server-side; require name, valid email and 12–128 character password; create pending registration only if eligible. Return generic 202 for submitted/duplicate/ineligible requests to prevent enumeration. Never accept roles or department IDs from unauthenticated clients. |
| POST /api/auth/login | JSON {email,password,rememberMe}; validate CSRF and credentials; return {user:{email,displayName,role}}, set signed JWT access cookie HttpOnly, Secure in production, SameSite=Lax/Strict, Path=/; issue fresh XSRF cookie |
| GET /api/auth/me | authenticated user {email,displayName,role}; 401 when session absent/expired; ensure XSRF cookie available |
| POST /api/auth/logout | revoke the session/token or refresh token, expire cookies; 204 |

Implement cookie JWT extraction and signature/issuer/audience/expiry verification; server-side session revocation/rotation as necessary. Do not disable CSRF for cookie authentication. Use CookieCsrfTokenRepository with Angular-compatible header X-XSRF-TOKEN and Spring Security SPA request handler. Local dev can omit Secure only for localhost HTTP; production HTTPS required. Rate-limit login, handle lockouts safely, avoid user enumeration, create admin with one-time secure credentials outside source. Public signup creates a pending employee access request, not an active account or authenticated session. The backend sends a short-lived, one-time email verification link (store only its token hash); an authorized administrator assigns a department and approved role and activates the account only after verification. Do not send or store plaintext passwords; prefer Argon2id or use an explicitly configured password encoder that safely supports the full 12–128 character range. Rate-limit registration and verification; reject pending, unverified and inactive accounts at login without revealing account existence. Admin invitations may use the same lifecycle. Add an admin-only pending registrations API and review UI with audit entries; the current UI has account creation and login only, not the separate verification/approval management screen. Forgot password currently provides administrator contact guidance; implement token-based reset endpoints and a corresponding page as a later coordinated UI/API change. Never return password hashes.

Role JSON values used by UI: Employee, Supervisor, Manager, Finance, Procurement, Management, Admin. Map them to Spring authorities ROLE_EMPLOYEE, ROLE_SUPERVISOR, etc. Permissions are additional restrictions, not replacements for record ownership and assigned workflow scope. Employees can create own requests and read/act only on own records. Supervisors and managers see only assigned/department-permitted records; Finance can approve and process financial operations, Procurement can process approved purchases, Management receives assigned high-value approvals and permitted reports, Admin configures system without implicit ability to approve every transaction. No self-approval or arbitrary role escalation. Check both action permission and current entity server-side; derive owner/actor/amount/currency/department from authenticated principal or verified DB records, never blindly from client fields. Administrators cannot remove last administrator access. For request detail endpoints, include approved read-only scopes if supported; list endpoints return only authorized records.

## 6. Common request API contract

The TypeScript models and original services under frontend/agroflow-frontend/src/app/features are canonical frontend field names. Return JSON arrays (not Spring Page envelopes) in this version; future pagination can be implemented jointly. Return consistent 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 stale/conflicting transition. Errors: {message,code,fieldErrors?}; never return stack traces or sensitive data.

Module roots: /api/ious, /api/petty-cash-requests, /api/procurement-requests. Each returns its respective IOU, PettyCashRequest or ProcurementRequest DTO (see models). The common `id` string is the unique public reference used in routes (server also stores internal PK). `attachments`, `approvalWorkflow`, `approvalHistory`, and procurement `items` are always arrays, empty if no entries. `ownerEmail` is actual request owner.

| Method / suffix of module root | Purpose |
|---|---|
| GET /mine | current user's requests |
| GET /{id} | authorized detail including approvals, client status and processing stage |
| POST /drafts | create draft; multipart |
| PUT /{id}/draft | update a draft or returned request; multipart |
| POST /submissions | create and submit in one transaction; multipart |
| POST /{id}/submit | update and submit a draft/returned request; multipart |
| POST /{id}/cancel | cancel eligible owned records; JSON {comment?} |
| POST /{id}/decisions | authorized current step decision JSON {decision: approve/reject/return,comment?} |

Multipart field names are defined in IOUService, PettyCashService and ProcurementService. IOU: purpose, description, amount, requiredDate, departmentId, departmentName, additionalNotes, repeated attachments. Petty cash: purpose, description, amount, expenseDate (required date in UI), expenseCategory, departmentId, departmentName, additionalNotes, attachments. Procurement: requestTitle, departmentId, departmentName, category, items (application/json part: array of {name,description,quantity,estimatedUnitPrice,estimatedTotalAmount}), requiredDate, justification, preferredSupplier, additionalNotes, attachments. Server must preserve existing attachments when editing unless explicit deletion is requested and recompute price totals.

General request API: GET /api/requests/mine → RequestRecord[], GET /api/requests/{id} → RequestRecord, POST /api/requests/{id}/cancel → RequestRecord. RequestRecord status values: Draft, Pending, Approved, Returned, Rejected, Cancelled, Completed. Use the extra processingStage string for granular status (Pending Supervisor Approval, Cash Issued, Settlement Submitted, Under Verification, Quotation Pending, Purchase Order Created, Partially Received, Invoice Pending etc.). Status/stage changes are server-owned.

## 7. Shared approval engine

Submission resolves active workflow rules by module, department and amount against the configured inclusive range. Use a deterministic specific-department-over-global priority and validate overlapping rules; reject missing/ambiguous required levels rather than silently skipping. Snapshot the workflow version and resolved ordered steps. Choose an active eligible assigned user by department hierarchy; if absent block submission or assign authorized escalation explicitly. Support low/medium/high paths through configured levels, not hard-coded limits. Procurement may require supervisor and manager followed by procurement processing; selected supplier can be submitted for purchase approval using the same engine. Rejection or return requires nonblank reason. Returned request is editable by owner and resubmission re-evaluates policy, retaining prior history. Approving one step advances exactly one step; last approval enters operational stage, not Completed. Every transition writes approval action, audit record and notification atomically (outbox for asynchronous delivery).

Approvals:
- GET /api/approvals/pending → ApprovalRecord[] including only currently assigned pending steps.
- GET /api/approvals/history → ApprovalRecord[] for the user's previous decisions.
- GET /api/approvals/{id} → ApprovalRecord for current or historically authorized step.
- POST /api/approvals/{id}/decision → updated ApprovalRecord, stable step identity; prevent repeated or stale decisions.
- Module decision endpoints above delegate to same engine, not an independent approval implementation.
- ApprovalRecord DTO from approvals/models/approval.model.ts. Required history and attachments arrays; approval levels and timestamps from DB.

## 8. Operational workspaces

To keep list/detail forms reusable, implement a projection/controller facade over the domain services. Never execute a raw action name as code; use explicit allow-listed commands per workspace.

GET /api/operations/{workspace} → {records: OperationRecord[], allowedCreateActions: string[], options: Record<string, {value,label}[]>}. Each record uses {id,reference,title,department,requester,status,amount,currency,updatedAt,details:[{label,value}],documents:[{id,fileName}],allowedActions: string[],options?:Record<string, {value,label}[]>}. Provide only actions the authenticated user is authorized to perform in that record's **current** state. Provide relevant options (IDs and display labels, e.g. active suppliers, approved quotation or order line). Docs links are authorized by attachment endpoints. Amount nullable for nonfinancial rows; use string ISO currency for financial rows, never mix currencies in comparison/sums.

POST /api/operations/{workspace}/actions for create actions; POST /api/operations/{workspace}/{id}/actions for record-specific actions. Multipart: payload application/json {action, values:{...fields}} and repeated documents files. Return 204 after committed update. The UI reloads and observes actual authoritative state. Exact allowed action/field definitions are in `features/operations/operations.models.ts`.

| Workspace | Domain behavior and role |
|---|---|
| iou-settlements, petty-cash-settlements | Finance issue_cash (paymentReference,issuedDate) only after approval; owner submit_settlement (actualAmount,returnedAmount,expenseDate, receipts); Finance verify_settlement or return_settlement (reason). Verify issued = spent + returned, with explicit accounting policy for over-spend; require receipt and appropriate finance authorization before completion. |
| procurement-review | Procurement starts quotation collection for an approved purchase (dueDate, comments), not before approval. |
| suppliers | Procurement create/update supplier fields, activate/deactivate. Validate unique registration details, block selection of inactive supplier. |
| quotations | Procurement add_quotation (requestId,supplierId,quotationNumber,amount,validUntil,document); compare by request and totals; select_supplier requires justification, then submit_purchase_approval advances configured engine. Record immutable quotations and selection. Implement quote line storage/validation from supplied quote against request items. |
| purchase-orders | Procurement create_purchase_order from approved selected quotation (quotationId,deliveryDate,deliveryAddress), derive order items and prices server-side, prevent duplicate order; mark_ordered records date. |
| goods-received | Procurement record_receipt per purchaseOrderItemId, quantity, deliveryNote, receivedDate, optional documents; prevent over-receipt and compute Partial/Fully Received automatically. |
| invoices | Procurement record_invoice (purchaseOrderId,invoiceNumber,invoiceDate,amount,document), submit_invoice to finance; Finance verify_invoice or return_invoice with reason. Match PO and cumulative goods receipts, validate amount/tax policy, prevent duplicate supplier invoice, only complete after verify. |

Use audit entries with source and destination stage on all actions. Do not allow users to manually choose arbitrary status. The workspace is a UI facade, not a new financial database table or permission bypass. Ensure owner can track granular stages on module detail, plus authorized operational record lists.

## 9. Administration, notification, dashboard, attachment and reporting APIs

| Endpoint | Response / implementation |
|---|---|
| GET /api/departments; POST; PUT/DELETE /{id} | Existing Department and DepartmentWrite DTO. GET authorized departments, admin writes. |
| GET /api/users; POST; PUT /{id} | UserRecord / UserWrite DTO. Admin only. Include role, department, active and server id. |
| GET /api/admin/roles | {roles:[{name,description,permissions:string[],editable}],permissions:[{key,label,description}]} |
| PUT /api/admin/roles/{name}/permissions | {permissions:string[]} → RoleRecord; explicit permission catalog, protect essential admin access |
| GET/POST /api/admin/approval-configurations; PUT/PATCH /{id} | ApprovalConfiguration DTO; PATCH {active}; POST ignores blank id and generates stable id. Validate scope, ranges, role and level. |
| GET/PUT /api/admin/settings | SystemSettings DTO; single base currency for Phase 1 aggregated reporting; do not change historical record currency |
| GET /api/admin/audit-logs?search&module&date&user | AuditLog[]; immutable records, restricted administrative access |
| GET /api/notifications/mine | NotificationRecord[]; only recipient |
| PATCH /api/notifications/{id}/status | {status:Read/Unread} → record |
| PATCH /api/notifications/read-all; DELETE /api/notifications/{id} | 204; update/hide own recipient record |
| GET /api/attachments/{id}/download | Authorize access to linked request/record, stream bytes with safe filename and Content-Disposition attachment; never expose filesystem paths. Validate MIME/signature, size, malware and storage ACL. |
| GET /api/dashboard?dateFrom&dateTo&department&status | DashboardSummary interface in dashboard-page.component.ts. Role-scoped counts, statusCounts, modules, monthly, departments, departmentOptions, recentRequests, pendingApprovals; use zero/empty arrays when valid but no data. |
| GET /api/reports?dateFrom&dateTo&department&requestType&status&requestedBy | ReportDataset interface: currency (org base), requests, approvalActivities; scope by role and department. Normalize all report amounts to same base currency using approved conversion or limit to a single currency; do not sum unlike currencies. |
| GET /api/reports/export?format=xlsx/pdf&...same filters | Authorized binary Excel/PDF response; use Apache POI / compatible PDF library, content type and attachment filename. |

Notification events: submit, next step, approve/reject/return, settlement required, quotation required, PO created/ordered, goods received, invoice submitted and completed. Persist in-app first; send email via async outbox when enabled. Audit record user, action, module, reference, previous/new status and stage, comment, timestamp. Expose actor and event records, not secret values.

## 10. Acceptance criteria before deployment

1. Submit signup, verify email, approve the pending account as an authorized admin, and sign in with real individual accounts, restore on page refresh, logout and ensure token/cookies revoked. Verify expired and unauthorized access.
2. Create, save/edit drafts, submit, return/edit/re-submit, reject/cancel and approve through each configured level. A different user must never edit or approve another user's request unless explicitly assigned.
3. Run IOU and Petty Cash end-to-end including cash issue, actual expenditure, receipts, unused amount, finance verification and audit.
4. Run procurement end-to-end with multiple requested items and quotations, supplier decision, purchase approval, PO creation, partial/full receiving, invoice submission and finance verification.
5. Verify all attachment access gates and logs; verify file validation and financial totals; test two simultaneous approvals/actions and duplicate invoices.
6. Validate dashboard/report results against database, exports, notification events, admin role and rule changes. Check mobile navigation and scrollable tables.
7. Configure HTTPS, encrypted backups, database restore, least-privilege database account, storage permissions, production environment secrets, observability and security scans. Use CI to build frontend and backend on every PR, run backend integration and UI tests. No production go-live based only on Angular compilation.

This frontend was authored to the specified UI and API contract, not a running complete server. Backend endpoints not yet implemented must be completed before a real full-stack workflow can run.
