# PRAMANA Security and Integration Reference

**Scope:** `PRAMANA/backend` (FastAPI backend)
**Last checked against code:** 12 to 28 November 2026 (see sections 3.4, 5.5 and 12), branch `pramana-hardening-h1-h5`
**Status:** Prototype. This document describes what the code does. It does not certify the system as secure or production-ready.

## 1. How to read this document

- **Implemented** means it was read in the source files listed in each section.
- **Test evidence** means a test with that name exists. Test names alone do not prove a behaviour. Section 12 states when the full suite was last run.
- **Open question** means a policy decision is not settled by the code. These are collected in section 15. Nothing there is a decision.
- No secrets, OTPs, tokens or real personal data appear here. Demo values from the README are not reproduced.

## 2. Security overview

PRAMANA is the evidence and case-intake layer of DHRISTI. Its security rests on seven mechanisms:

| Mechanism | What it protects against | Main source |
|---|---|---|
| OTP second factor with attempt limit | Stolen or guessed passwords, OTP brute-forcing | `app/api/auth.py` |
| JWT bearer tokens, active-user check | Unauthenticated or deactivated users | `app/security/auth.py` |
| Role checks (`require_roles`) | Privilege misuse on restricted actions | `app/security/auth.py` |
| Case-level access control | Officers reading cases outside their remit | `app/security/case_access.py` |
| FIR workflow state checks | Evidence or investigation work on unapproved FIRs | `app/api/cases.py` |
| SHA-256 evidence and case hashing | Silent modification of files or case records | `app/services/integrity_service.py` |
| Hash-chained audit log | Silent edits to the activity record | `app/services/audit_service.py` |

## 3. Roles and case-level access

Roles are the `RoleEnum` values in `app/models/domain.py`:

| Enum | Stored value |
|---|---|
| `IO` | Investigating Officer |
| `SO` | Station Officer |
| `SUPERVISOR` | Department Supervisor |
| `ADMIN` | System Administrator |

### 3.1 Case visibility (implemented)

Source: `app/security/case_access.py`. The same rules are applied one case at a time (`can_access_case`) and to list queries (`filter_visible_cases`).

| Role | Cases visible |
|---|---|
| ADMIN, SUPERVISOR | All cases |
| SO | Cases whose `station_id` equals the SO's profile station. No profile or no station means no cases. |
| IO | Cases they created, or cases where `investigating_officer_id` is their profile. |
| Any other role | None |

### 3.2 404 for inaccessible cases (implemented)

`authorize_case_or_404` returns the same `404 Case not found` whether a case does not exist or the user may not see it. This prevents probing for case existence. When the case exists but access is denied, an `ACCESS_DENIED` audit event is written and committed before the 404 is raised.

### 3.3 Role denials are 403, not 404

Role-based restrictions return `403`, for example an IO calling approve. The 404 rule applies only to case-level access. In approve and reject, the role check runs before the case lookup, so an unauthorized role gets 403 even for a case id that does not exist.

### 3.4 Which endpoints use case access

- `cases.py`: get, update, submit, approve, reject, start-investigation and verify-integrity use `authorize_case_or_404`. Search, list and pending-approval use `filter_visible_cases`.
- `evidence.py`: all five evidence endpoints use `authorize_case_or_404`.
- `records.py`: all 8 routes (7 POST: it-records, cdr, financial, cctv, vehicles, locations, statements; 1 GET: records) call `authorize_case_or_404`. The 7 POST routes also call `ensure_investigation_active`, which returns `403` with code `INVESTIGATION_NOT_ACTIVE` unless the FIR is APPROVED or INVESTIGATION_ACTIVE. The GET records route does not call it, and no other FIR-state check appears in the file. No role check appears in the file: the router has only a `/cases` prefix with no router-level dependencies, and each route depends only on the database session and the active-user check. In practice any active user with case access can use these routes (confirmed by grep on 12 November 2026; see open question 13). Test evidence: `test_records_follow_case_access`.

## 4. Authentication, OTP and attempt limits

Source: `app/api/auth.py`, `app/security/auth.py`, `app/config.py`.

### 4.1 Login: `POST /auth/login` (implemented)

1. The user is looked up by `officer_id` and `mobile_number`, and the password is verified with bcrypt.
2. On failure, a `FAILED` `ACCESS_DENIED` audit event is written and the API returns `401` with a generic message that does not say which field was wrong.
3. On success, a 6-digit OTP is generated with `secrets.randbelow`, earlier OTPs for that officer are marked used, and a new OTP session expiring in 5 minutes is stored. A `LOGIN` event is audited.
4. The response is `{"message": "OTP sent to registered mobile number"}`. The OTP appears in the response as `mock_otp` only when `DEMO_MODE` is true and `ENV` is not `production`/`prod`.

### 4.2 OTP verification: `POST /auth/verify-otp` (implemented)

- The latest unused OTP session for the officer is compared with `secrets.compare_digest`.
- A wrong code increments `failed_attempts` and writes an audit event (`ACCESS_DENIED`, or `OTP_LOCKED` on lockout). The submitted OTP is never written to the audit log. The response is `400 Invalid OTP`.
- When `failed_attempts` reaches `OTP_MAX_ATTEMPTS` (default 5), the session is invalidated and the API returns `429`. A new login is required.
- A correct but expired code returns `400 OTP expired` and is audited. It does not count as a failed attempt.
- A user who is missing or inactive gets `403 Account not available`.
- On success, the OTP is marked used, `OTP_VERIFIED` is audited, and a JWT is returned.

### 4.3 JWT and active-user check

- Tokens use `HS256` (configurable) and expire after `ACCESS_TOKEN_EXPIRE_MINUTES` (default 60). Claims are `sub` (officer id), `role` and `exp`.
- `get_current_user` loads the user from the database by `sub`. **The `role` claim is not used for authorization**, so a role change in the database takes effect on the next request.
- `get_current_active_user` rejects inactive users with `400 Inactive user`.
- `require_roles(...)` returns `403` when the user's role is not in the allowed list.

### 4.4 Test evidence

`test_otp_demo_mode_and_jwt_role`, `test_inactive_user_cannot_verify_otp`, `test_otp_wrong_attempts_below_limit_then_success`, `test_otp_locked_after_max_attempts`, `test_otp_failed_attempts_audited_without_otp`.

## 5. FIR workflow

Source: `app/api/cases.py`. `FIRStatus` values are DRAFT, SUBMITTED, PENDING_SI_APPROVAL, APPROVED, REJECTED, INVESTIGATION_ACTIVE and CLOSED.

### 5.1 Implemented transitions

| Action | Endpoint | Allowed users | Required state | New state |
|---|---|---|---|---|
| File FIR | `POST /cases/`, `POST /cases/file-fir` | Any active user (see 5.2) | none | PENDING_SI_APPROVAL |
| Approve | `POST /cases/{id}/approve` | SO, SUPERVISOR with case access; not the creator or submitter | PENDING_SI_APPROVAL or SUBMITTED | APPROVED |
| Reject | `POST /cases/{id}/reject` | SO, SUPERVISOR with case access | PENDING_SI_APPROVAL or SUBMITTED | REJECTED |
| Edit | `PUT /cases/{id}` | Creator only | REJECTED | REJECTED (unchanged) |
| Resubmit | `POST /cases/{id}/submit` | Creator only | REJECTED | PENDING_SI_APPROVAL |
| Start investigation | `POST /cases/{id}/start-investigation` | SO, SUPERVISOR, or the assigned IO, with case access | APPROVED | INVESTIGATION_ACTIVE |

- A wrong state returns `409`.
- Rejection stores the reason. If none is given, the default text is "Returned by Station Officer for revisions".
- Approval and investigation start are separate steps.
- `station_id` cannot be edited after filing.
- **Filing validation (H4):** `fir_number`, `district` and `state` are required, trimmed and must not be blank or null. Otherwise `422`, with nothing written.
- **Edit semantics (H4):** `PUT /cases/{id}` is a partial update. Only supplied fields change. Explicit `null` clears only `date_of_registration`, `offence_sections`, `complainant_info`, `incident_date`, `incident_location` and `description`. `fir_number`, `district`, `state` and `priority` reject `null` and blank values. A body with no editable fields returns `422` with code `NO_EDITABLE_FIELDS`. `station_id` and unknown keys are ignored.
- **Integrity check before edit (H4):** the stored hash is verified before any change. On mismatch the edit is blocked with `409` and code `CASE_INTEGRITY_VIOLATION`, the hash and data are left as they were, and no `CASE_UPDATED` event is written.
- Every transition recomputes `integrity_hash` and writes an audit event.

### 5.2 Filing rules

- SO and IO get the station from their officer profile. Without a profile station, the request is rejected with 400.
- ADMIN and SUPERVISOR must supply a valid `station_id`.
- The FIR is created directly in PENDING_SI_APPROVAL, and two events, `FIR_CREATED` and `FIR_SUBMITTED`, are audited.

### 5.3 Differences from the intended policy

- `DRAFT` and `SUBMITTED` exist in the enum, but `DRAFT` is never set. `SUBMITTED` is accepted as a pending state but never set.
- ADMIN cannot approve, reject or start an investigation (`is_si_authorized` allows only SO and SUPERVISOR).
- Reject has no self-rejection block. Approve does.

### 5.4 Test evidence

`test_fir_workflow_and_authorization`, `test_fir_workflow_roles_and_stations`, `test_no_self_approval`, `test_case_edit_rules`, `test_file_fir_station_rules`, `test_denied_approve_reject_audit_persisted`.

### 5.5 Status fields

- `fir_status` is the authoritative FIR lifecycle state on every case response.
- `status` on case API responses (`CaseOut.status`) is the legacy stored `Case.status` column. Lifecycle endpoints never update it, so it can remain "Draft" after submission, approval, rejection or investigation start. Do not use it for lifecycle decisions.
- `status` on the integration endpoint (section 9) is different: it is derived from `fir_status` (`APPROVED` becomes `Active`, `INVESTIGATION_ACTIVE` becomes `Under Investigation`), and `fir_status` is returned alongside it.
- The PRAMANA frontend uses `fir_status` for all lifecycle decisions (confirmed by grep on 28 November 2026).

## 6. Evidence handling

Source: `app/api/evidence.py`. Evidence endpoints use the integer case primary key, unlike case endpoints, which accept the integer primary key or the display id. FIR numbers are not accepted as identifiers, because they are not unique.

| Action | Endpoint | Who | Behaviour |
|---|---|---|---|
| Upload | `POST /cases/{id}/evidence` | Any active user with case access | See 6.1 |
| List | `GET /cases/{id}/evidence` | Any active user with case access | Audited as `EVIDENCE_VIEWED` |
| Archive | `POST /cases/{id}/evidence/{eid}/archive` | SUPERVISOR, ADMIN, with case access | See 6.2 |
| Verify | `POST /cases/{id}/evidence/{eid}/verify` | Any active user with case access | See 7 |
| Audit trail | `GET /cases/{id}/evidence/{eid}/audit` | SUPERVISOR, ADMIN, with case access | Returns audit rows for that evidence |

### 6.1 Upload rules

1. The FIR must be APPROVED or INVESTIGATION_ACTIVE. Otherwise: audited `ACCESS_DENIED` and `403` with code `INVESTIGATION_NOT_ACTIVE`. Upload is therefore allowed after approval, before the investigation is started.
2. Active evidence is capped at `MAX_EVIDENCE_FILES_PER_CASE` (default 5). Beyond that: `409`.
3. The filename is reduced to its basename (path parts are discarded) and truncated to 255 characters. An empty name returns 400.
4. The file is read with a bound of `MAX_UPLOAD_BYTES` (50 MB). Larger files return `413`. See section 11 for how this limit is configured.
5. SHA-256 is computed, the file is stored in MinIO under a random UUID object name, and the hash and metadata are stored in the database. `EVIDENCE_UPLOADED` is audited.
6. If storage fails, the API returns `503` and saves nothing.

### 6.2 Archiving

- A non-empty reason is required (400 otherwise). Archiving an already archived item returns 409.
- Only the status changes. The stored object and the hash are not deleted or modified.
- Archiving frees an active slot toward the limit of 5.
- The reason and previous status are written to the audit event.

### 6.3 Test evidence

`test_evidence_access_boundaries`, `test_upload_size_limit`, `test_upload_blocked_before_approval`, `test_archive_rules`, `test_evidence_audit_trail_roles`.

## 7. Integrity verification

### 7.1 Evidence (`app/api/evidence.py`)

| Situation | HTTP | Status | Evidence record |
|---|---|---|---|
| Hash matches | 200 | `VERIFIED` | `integrity_status`, `last_verified_at` updated |
| Hash differs | 200 | `INTEGRITY_VIOLATION` | marked violation, audited |
| Object reported missing (`NoSuchKey`, `NoSuchObject`) | 200 | `INTEGRITY_VIOLATION` | marked violation, audited |
| Storage unreachable or any other error | 503 | `VERIFICATION_UNAVAILABLE` | **not modified**; `VERIFICATION_UNAVAILABLE` audited |

The last row is the key rule: **a storage outage is never reported as tampering.** The stored hash is never overwritten.

### 7.2 Case records (`app/services/integrity_service.py`, `app/api/cases.py`)

- `integrity_hash` is a SHA-256 over a fixed set of case fields (case id, FIR number, station, district, state, dates, offence sections, complainant, incident details, description, priority, creator and `fir_status`). Approver, rejection details and timestamps are not in the hash.
- `POST /cases/{id}/verify-integrity` recomputes and compares the hash. It audits `INTEGRITY_CHECK` or `INTEGRITY_VIOLATION`.
- If no hash is stored, verification reports valid.
- After an authorized edit of a rejected FIR the hash is recalculated, and that is not treated as a verification. The audit event records whether the old hash was valid before the edit.

### 7.3 Test evidence

`test_verify_ok_tampered_missing_and_outage`, `test_evidence_verification_and_tampering`, `test_case_integrity_verification`.

## 8. Audit log

Source: `app/services/audit_service.py`, `app/api/audit.py`, `app/main.py`.

### 8.1 Hash chain

Each event stores `previous_hash` and `current_hash`, where the hash is SHA-256 over:
`action | officer_id | case_id | evidence_id | record_id | result | timestamp (to the second) | metadata JSON | previous_hash`

`GET /audit/verify` walks all events in id order and reports the first broken link or mismatched hash.

### 8.2 Access

| Endpoint | Who |
|---|---|
| `GET /audit/verify` | SUPERVISOR, ADMIN |
| `GET /audit/logs` (filters: case, officer, action, evidence, result) | SUPERVISOR, ADMIN |
| `GET /audit-logs` (in `main.py`) | SUPERVISOR, ADMIN |
| `GET /cases/{id}/evidence/{eid}/audit` | SUPERVISOR, ADMIN, plus case access |

Test evidence: `test_audit_endpoints_restricted`, `test_audit_log_routes_restricted`, `test_audit_chain_verification`.

### 8.3 What the chain does not cover (from the code)

- `description`, `role`, `ip_address`, `user_agent` and `department_id` are **not** in the hash. Editing them would not be detected.
- The hash is a plain SHA-256, not a keyed one. Someone with write access to the database could recompute a consistent chain.
- Deleting the most recent events would not be detected by the chain check.
- On SQLite, `record_event` takes the database writer lock (`BEGIN IMMEDIATE`) before reading the latest row and holds it until the caller commits or rolls back, so concurrent writers cannot fork the chain (covered by `test_audit_chain_concurrency.py`). The code states that PostgreSQL concurrency protection is not implemented or verified.
- `/audit/logs` has no pagination.

### 8.4 Events seen in the code

LOGIN, OTP_VERIFIED, OTP_LOCKED, ACCESS_DENIED, FIR_CREATED, FIR_SUBMITTED, FIR_APPROVED, FIR_REJECTED, INVESTIGATION_STARTED, CASE_UPDATED, FIR_VIEWED, INTEGRITY_CHECK, INTEGRITY_VIOLATION, EVIDENCE_UPLOADED, EVIDENCE_VIEWED, EVIDENCE_ARCHIVED, EVIDENCE_VERIFIED, VERIFICATION_UNAVAILABLE, DATA_CREATED (all seven record POST routes), INTEGRATION_CASE_READ, INTEGRATION_ACCESS_DENIED. The `result` field uses SUCCESS, FAILED, DENIED and ERROR with no single convention. A failed storage upload is not audited.

## 9. Integration endpoint

Source: `app/api/integration.py`. Purpose: let Application 2 (TRINETRA / network analysis) read structured case data.

`GET /integration/cases/{case_id_display}`

| Aspect | Behaviour |
|---|---|
| Authentication | Bearer token for an active user |
| Authorization | Role must be Department Supervisor or System Administrator (compared as `RoleEnum` values). Denials are audited. |
| Case lookup | By `case_id_display`, then `authorize_case_or_404`. A missing or forbidden case returns the same 404. |
| Audit logging | Successful reads (`INTEGRATION_CASE_READ`) and denials (`INTEGRATION_ACCESS_DENIED`) are audited. |
| FIR-state filtering | Only `APPROVED` and `INVESTIGATION_ACTIVE` cases are returned. Other states get the same 404 as a missing case. |

Responses:

| Code | Meaning |
|---|---|
| 200 | Case data (below) |
| 401 | Missing or invalid token |
| 400 | Inactive user |
| 403 | Role not Supervisor or Admin |
| 404 | Case not found |

The 200 body has three parts. `case` holds `case_id`, `fir_number`, `status`, `fir_status` and `registration_date`. `fir_status` is the authoritative FIR lifecycle state (`APPROVED` or `INVESTIGATION_ACTIVE`). `status` is derived from it (`APPROVED` becomes `Active`, `INVESTIGATION_ACTIVE` becomes `Under Investigation`); the stored `Case.status` column is not used because lifecycle endpoints never update it. `registration_date` is a naive UTC datetime with no offset, so consumers must treat it as UTC. `entities` holds `persons` (name and role from statements), `phones` (number and other number from call records), `vehicles` (registration and type) and `bank_accounts` (sender and receiver). `evidence_metadata` is a list with `id`, `hash` and `status` per item. The storage reference is not returned. Note that the payload contains personal and financial identifiers.

Test evidence: `test_supervisor_and_admin_get_valid_json`, `test_no_storage_reference_leaked`, `test_io_and_so_forbidden`, `test_unauthenticated_rejected`, `test_unknown_case_returns_404_for_supervisor`, `test_status_is_mapped_and_fir_status_reported`, `test_integration_read_does_not_modify_stored_case_status`.

## 10. Configuration and production safeguards

Source: `app/config.py`, `.env.example`. Settings come from environment variables or a `.env` file in the directory the server is started from. `.env` must never be committed. `.env.example` lists the variable names.

| Setting | Default | Notes |
|---|---|---|
| `ENV` | development | Accepts production/prod or development/dev/local/test/testing, case and space insensitive. Any other value stops startup. |
| `DEMO_MODE` | false | Enables OTP echo in the login response outside production. |
| `OTP_MAX_ATTEMPTS` | 5 | |
| `SECRET_KEY` | empty | In development an empty key becomes a random per-start key (tokens stop working after a restart). Required in production. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 60 | |
| `MAX_EVIDENCE_FILES_PER_CASE` | 5 | |
| `MINIO_*` | local defaults | Defaults are rejected in production. |

When `ENV` is production, startup fails closed if any of these is true:
- `SECRET_KEY` is empty, shorter than 32 characters, contains a placeholder marker, or has too little character variety.
- `DEMO_MODE` is true.
- MinIO credentials are empty or still the MinIO defaults.

Test evidence: `test_production_config_validation`, `test_prod_config_accepts_strong_values`, `test_prod_config_rejects_unsafe`, `test_unknown_env_fails_closed`, `test_env_value_is_case_and_space_insensitive`, `test_dev_default_secret_is_random_and_strong`.

## 11. Storage (MinIO) behaviour

Source: `app/services/storage.py`.

- Creating the client opens no connection. The bucket is checked or created on the first upload, not at import (`test_storage_module_imports_without_minio`).
- Uploads and downloads use plain MinIO calls. Error handling is done by the callers in `evidence.py` (sections 6.1 and 7.1).
- Upload size: `evidence.py` reads `MAX_EVIDENCE_FILE_SIZE_MB` with a fallback of 50, but that setting does not exist in `config.py`. The limit is therefore 50 MB unless the field is added. Setting it in `.env` has not been verified to work.
- Files are read fully into memory during upload and verification.
- There is no file-type allowlist.
- No evidence download endpoint was found in `evidence.py`.
- If the database commit fails after a successful storage upload, the stored object is left without a database record.

## 12. Testing and verification status

Test files in `PRAMANA/backend` (8): `test_integrity_and_audit.py`, `test_security_hardening.py`, `test_integration_endpoint.py`, `test_audit_chain_concurrency.py`, `test_cctv_records.py`, `test_record_endpoints.py`, `test_evidence_workflow.py`, `test_fir_lifecycle.py`.

Run the tests against a temporary SQLite database only, never `pramana.db`:

```bash
cd PRAMANA/backend
# activate the virtual environment first
TESTDIR=$(mktemp -d /tmp/pramana_test.XXXXXX)
export DATABASE_URL="sqlite:///$TESTDIR/test.db"
python -m pytest -q
echo "pytest exit: $?"
rm -rf "$TESTDIR"
```

- Verified on 28 November 2026: 268 passed, exit code 0, with all eight files in normal order and again in reverse order, each run on a fresh temporary database. The count includes the H1 to H5 tests.
- Five files (`test_audit_chain_concurrency.py`, `test_cctv_records.py`, `test_evidence_workflow.py`, `test_fir_lifecycle.py`, `test_record_endpoints.py`) refuse to run unless `DATABASE_URL` points under a temporary directory.
- The other three (`test_integrity_and_audit.py`, `test_security_hardening.py`, `test_integration_endpoint.py`) create their own temporary database and override `get_db`, but have no such guard. `app/main.py` runs `create_all` when it is imported (line 10), before any override applies. That only creates missing tables, but it runs against whatever database is configured, so always set a temporary `DATABASE_URL` first.
- Storage in tests: `test_evidence_workflow.py`, `test_security_hardening.py` and `test_integrity_and_audit.py` replace storage with an in-memory fake. `test_cctv_records.py` and `test_integration_endpoint.py` insert evidence rows directly with a placeholder storage reference. The other three files do not reference storage.
- Concurrent audit-chain writes are covered by `test_audit_chain_concurrency.py`. The per-case evidence limit and the archive-frees-a-slot rule are covered by `test_evidence_limit_and_archive_frees_slot`.
- Real MinIO operations are not verified by any test. Production deployment has not been verified.
- The frontend was checked with `npm run build` only (TypeScript and Vite, exit 0). No frontend tests were run.

## 13. Known limitations

- OTP codes are stored as plain text in the database. No SMS or other delivery mechanism was found in `api/auth.py`, although the login response says an OTP was sent.
- No rate limiting or lockout on `/auth/login` (failures are only audited).
- No token revocation, logout or refresh was seen in the reviewed files.
- CORS allows all origins together with credentials (`main.py`, marked "for development").
- Tables are created at startup with `create_all` and no migration tooling was reviewed.
- Search and list endpoints are not paginated and are not audited.
- A case with an empty `integrity_hash` (legacy or seed data) verifies as VERIFIED, because `verify_case_integrity` treats a missing stored hash as valid.
- Each call to `POST /cases/{id}/verify-integrity` writes a new audit event, so repeated requests on a tampered case record repeated `INTEGRITY_VIOLATION` events.
- The audit hash covers action, officer id, case id, evidence id, record id, result, timestamp, metadata and the previous hash. Description, user id, role, department id, IP address and user agent are not part of it.
- A restored tampered evidence file returns the row to VERIFIED. This is pinned by an existing test and was a policy decision.
- There is no evidence file download endpoint. The stored object is only read inside the verify route.
- If the database commit fails after the file has been uploaded, the stored object is orphaned. No cleanup code exists in `evidence.py`.
- Tests fake or bypass the storage layer, and no test uses a live MinIO server.
- The OTP attempt limit needs a `failed_attempts` column on `otp_sessions`. The `pramana.db` committed in the repository was created without it, and `create_all` does not add columns to existing tables, so login and OTP verification fail against that file. Create a fresh database with `app/seed.py` or add the column manually. No migration tooling exists.
- Audit-chain concurrency protection exists for SQLite only. On PostgreSQL, which `requirements.txt` supports through `asyncpg` and `psycopg2-binary`, concurrent audit writes could still fork the chain.
- Outside PRAMANA source: committed merge-conflict markers exist in nine files under `TRINETRA/frontend` in repository history, including `origin/main`. This is a separate task for the TRINETRA owner and is not changed here.
- The audit endpoints (`/audit/logs`, `/audit/verify`, `/audit-logs`) are now restricted to Supervisor and Admin, but the frontend ledger page and its links in the Dashboard, SIApprovals and CaseDetails pages are shown to every role and do not handle a 403. IO and SO users who open the ledger see an empty page with no error message.
- The audit-chain limitations in 8.3 and the file-handling limitations in section 11 apply.

## 14. Differences from the README

- The README describes a fixed mock OTP and a demo password. The code generates a random OTP, and it is exposed only when `DEMO_MODE=true` outside production.
- The README says to install `bcrypt<4.0.0`, but `requirements.txt` now pins `bcrypt==4.0.1`.
- The README says the Integration API requires Supervisor or Admin. This matches the code.

## 15. Open questions (policy decisions needed)

1. Resolved: integration reads and denials are now audited.
2. Resolved: only `APPROVED` and `INVESTIGATION_ACTIVE` cases are exposed.
3. Should ADMIN be allowed to approve, reject or start investigations?
4. Should the officer who filed an FIR be blocked from rejecting it, as approval already is?
5. Should evidence upload wait for INVESTIGATION_ACTIVE rather than allow APPROVED?
6. Are the DRAFT and SUBMITTED states planned? They are currently unused.
7. Should upload failures, and a pre-check of the file limit, be audited?
8. What should the audit `result` vocabulary be?
9. Is an evidence download endpoint planned, and under which access rules?
10. Should OTPs be hashed, and which delivery channel will production use?
11. Should the audit hash cover description, role, IP and user agent, and should it be keyed?
12. Which production CORS origins are allowed?
13. Should the records endpoints be limited by role, and should the GET records route apply the same FIR-state rule as the POST routes?
14. Should the frontend hide the ledger link from roles that cannot call the audit endpoints, and show an access-denied message instead of an empty page?
