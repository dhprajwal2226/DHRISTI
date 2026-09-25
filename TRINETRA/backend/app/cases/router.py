"""
ABAC Cases Router.
GET /cases/{case_id}/access

Loads REAL investigation data from data/abac_dataset/data/synthetic/raw/initial/*.csv
and returns the complete case payload for FULL_ACCESS, or safe metadata for METADATA_ONLY.

The backend performs the ABAC decision — protected data is NEVER returned before a positive decision.
"""
import csv
import os
from fastapi import APIRouter, HTTPException, Query
from typing import Optional, Any

router = APIRouter()

# ── Resolve paths ──────────────────────────────────────────────────────────────
_BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
_ABAC_DIR = os.path.join(_BASE, "data", "abac_dataset")
_DATA_DIR = os.path.join(_ABAC_DIR, "data", "synthetic", "raw", "initial")
_CASES_CSV = os.path.join(_ABAC_DIR, "abac_cases.csv")
_OFFICERS_CSV = os.path.join(_ABAC_DIR, "abac_officers.csv")


# ── Generic CSV loader ────────────────────────────────────────────────────────
def _read_csv(filename: str) -> list[dict]:
    """Read a CSV from the data dir and return list of dicts."""
    path = os.path.join(_DATA_DIR, filename)
    if not os.path.exists(path):
        return []
    rows = []
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rows.append({k.strip(): v.strip() for k, v in row.items()})
    return rows


def _load_abac_cases() -> dict[str, dict]:
    cases = {}
    with open(_CASES_CSV, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            cid = row["case_id"].strip().upper()
            cases[cid] = {
                "case_id": cid,
                "assigned_officer_id": row["assigned_officer_id"].strip().upper(),
                "sensitivity": row["sensitivity"].strip().upper(),
                "status": row["status"].strip().upper(),
            }
    return cases


def _load_officers() -> dict[str, dict]:
    officers = {}
    with open(_OFFICERS_CSV, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            officers[row["officer_id"].strip().upper()] = {
                "name": row["name"].strip(),
                "role": row["role"].strip(),
                "department": row["department"].strip(),
            }
    return officers


# ── Data aggregation ──────────────────────────────────────────────────────────
def _build_full_case_payload(case_id: str, abac_row: dict) -> dict:
    """
    Dynamically gather ALL records belonging to this case_id from every dataset CSV.

    Direct match:  records where case_id column == requested case_id
    Indirect:      persons linked via statements/FIRs, phones/vehicles/accounts linked via persons
    """
    cid = case_id.upper()

    # 1. Case details from cases.csv
    all_cases = _read_csv("cases.csv")
    case_detail = next((c for c in all_cases if c.get("case_id", "").upper() == cid), None)

    # 2. FIR reports (direct case_id FK)
    all_firs = _read_csv("fir_reports.csv")
    fir_reports = [r for r in all_firs if r.get("case_id", "").upper() == cid]

    # 3. CDR records (direct case_id FK — only records tagged to this case)
    all_cdr = _read_csv("cdr.csv")
    cdr_records = [r for r in all_cdr if r.get("case_id", "").upper() == cid]

    # 4. CCTV events (direct case_id FK)
    all_cctv = _read_csv("cctv_events.csv")
    cctv_events = [r for r in all_cctv if r.get("case_id", "").upper() == cid]

    # 5. Financial transactions (direct case_id FK)
    all_txns = _read_csv("financial_transactions.csv")
    financial_transactions = [r for r in all_txns if r.get("case_id", "").upper() == cid]

    # 6. Statements (direct case_id FK)
    all_stmts = _read_csv("statements.csv")
    statements = [r for r in all_stmts if r.get("case_id", "").upper() == cid]

    # 7. Collect all person IDs linked to this case
    person_ids: set[str] = set()
    for stmt in statements:
        pid = stmt.get("person_id", "").strip()
        if pid:
            person_ids.add(pid)
    # Persons spotted in CCTV events for this case
    for ev in cctv_events:
        pid = ev.get("person_id", "").strip()
        if pid:
            person_ids.add(pid)

    # 8. All persons (filter to case-linked person IDs)
    all_persons = _read_csv("persons.csv")
    persons = [p for p in all_persons if p.get("person_id", "") in person_ids]

    # 9. Phones linked to case persons
    all_phones = _read_csv("phones.csv")
    phones = [ph for ph in all_phones if ph.get("owner_person_id", "") in person_ids]

    # Also find phones from CDR records
    phone_ids_from_cdr: set[str] = set()
    for c in cdr_records:
        phone_ids_from_cdr.add(c.get("caller_phone_id", ""))
        phone_ids_from_cdr.add(c.get("receiver_phone_id", ""))
    phone_ids_from_cdr.discard("")
    # Add phones from CDR that are not already person-linked
    existing_phone_ids = {ph.get("phone_id", "") for ph in phones}
    for ph in all_phones:
        if ph.get("phone_id", "") in phone_ids_from_cdr and ph.get("phone_id", "") not in existing_phone_ids:
            phones.append(ph)

    # 10. Vehicles linked to case persons or spotted in CCTV events
    vehicle_ids_from_cctv: set[str] = set()
    for ev in cctv_events:
        vid = ev.get("vehicle_id", "").strip()
        if vid:
            vehicle_ids_from_cctv.add(vid)

    all_vehicles = _read_csv("vehicles.csv")
    vehicles = [v for v in all_vehicles if
                v.get("owner_person_id", "") in person_ids or
                v.get("vehicle_id", "") in vehicle_ids_from_cctv]

    # 11. Accounts linked to case persons
    all_accounts = _read_csv("accounts.csv")
    accounts = [a for a in all_accounts if a.get("holder_person_id", "") in person_ids]

    # Also find accounts from financial transactions
    acct_ids_from_txn: set[str] = set()
    for txn in financial_transactions:
        acct_ids_from_txn.add(txn.get("from_account", ""))
        acct_ids_from_txn.add(txn.get("to_account", ""))
    acct_ids_from_txn.discard("")
    existing_acct_ids = {a.get("account_id", "") for a in accounts}
    for a in all_accounts:
        if a.get("account_id", "") in acct_ids_from_txn and a.get("account_id", "") not in existing_acct_ids:
            accounts.append(a)

    # 12. Locations referenced in this case
    location_ids: set[str] = set()
    if case_detail:
        loc = case_detail.get("location_id", "").strip()
        if loc:
            location_ids.add(loc)
    for ev in cctv_events:
        loc = ev.get("location_id", "").strip()
        if loc:
            location_ids.add(loc)
    for c in cdr_records:
        loc = c.get("location_id", "").strip()
        if loc:
            location_ids.add(loc)

    all_locations = _read_csv("locations.csv")
    locations = [l for l in all_locations if l.get("location_id", "") in location_ids]

    # ── Build response ─────────────────────────────────────────────────────────
    result: dict[str, Any] = {
        "case_details": None,
        "sensitivity": abac_row["sensitivity"],
        "assigned_officer_id": abac_row["assigned_officer_id"],
        "abac_status": abac_row["status"],
    }

    if case_detail:
        result["case_details"] = case_detail

    # Only include collections that have data
    if fir_reports:
        result["fir_reports"] = fir_reports
    if persons:
        result["persons"] = persons
    if phones:
        result["phones"] = phones
    if cdr_records:
        result["cdr"] = cdr_records
    if cctv_events:
        result["cctv_events"] = cctv_events
    if vehicles:
        result["vehicles"] = vehicles
    if locations:
        result["locations"] = locations
    if accounts:
        result["accounts"] = accounts
    if financial_transactions:
        result["financial_transactions"] = financial_transactions
    if statements:
        result["statements"] = statements

    return result


def _build_metadata_only(case_id: str, abac_row: dict) -> dict:
    """
    Safe metadata for non-assigned officers on NON-SENSITIVE cases.
    No evidence, no persons, no detailed records.
    """
    cid = case_id.upper()
    all_cases = _read_csv("cases.csv")
    case_detail = next((c for c in all_cases if c.get("case_id", "").upper() == cid), None)

    return {
        "case_details": {
            "case_id": cid,
            "incident_type": case_detail.get("incident_type", "—") if case_detail else "—",
            "location_id": case_detail.get("location_id", "—") if case_detail else "—",
            "incident_time": case_detail.get("incident_time", "—") if case_detail else "—",
            "description": case_detail.get("description", "—") if case_detail else "—",
        },
        "sensitivity": abac_row["sensitivity"],
        "abac_status": abac_row["status"],
    }


# ── ABAC Engine ────────────────────────────────────────────────────────────────
def _abac_decision(officer_id: str, case_row: dict, approved_grants: set) -> str:
    oid = officer_id.strip().upper()
    assigned = case_row["assigned_officer_id"]
    sensitivity = case_row["sensitivity"]
    case_id = case_row["case_id"]

    if (oid, case_id) in approved_grants:
        return "FULL_ACCESS"
    if oid == assigned:
        return "FULL_ACCESS"
    if sensitivity == "NON-SENSITIVE":
        return "METADATA_ONLY"
    return "REQUEST_ACCESS"


# ── Endpoint ───────────────────────────────────────────────────────────────────
@router.get("/{case_id}/access")
def get_case_access(case_id: str, officer_id: str = Query(..., description="Logged-in officer ID")):
    from ..access_requests.router import get_approved_grants

    cid = case_id.strip().upper()
    oid = officer_id.strip().upper()

    cases = _load_abac_cases()
    officers = _load_officers()

    if oid not in officers:
        raise HTTPException(status_code=401, detail=f"Officer '{oid}' not recognised.")
    if cid not in cases:
        raise HTTPException(status_code=404, detail=f"Case '{cid}' not found.")

    case_row = cases[cid]
    approved = get_approved_grants()
    decision = _abac_decision(oid, case_row, approved)

    if decision == "FULL_ACCESS":
        return {
            "decision": "FULL_ACCESS",
            "case_id": cid,
            "case": _build_full_case_payload(cid, case_row),
            "message": None,
        }
    elif decision == "METADATA_ONLY":
        return {
            "decision": "METADATA_ONLY",
            "case_id": cid,
            "case": _build_metadata_only(cid, case_row),
            "message": "You have read-only access to case metadata. Detailed intelligence is restricted.",
        }
    else:
        return {
            "decision": "REQUEST_ACCESS",
            "case_id": cid,
            "case": None,
            "message": "This is a sensitive case and your Officer ID is not authorised. Submit a request to gain access.",
        }
