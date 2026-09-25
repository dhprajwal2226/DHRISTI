"""
ABAC Access Requests Router.
In-memory store for this prototype - persists for the server lifetime.
Stores pending/approved/denied access requests.
"""
import csv
import os
import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel

router = APIRouter()

# In-memory store: { request_id: {...} }
_access_requests: dict[str, dict] = {}

# Approved overrides: set of (officer_id, case_id) tuples granted via approved requests
_approved_grants: set[tuple[str, str]] = set()

# Resolve CSV paths
_BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
_OFFICERS_CSV = os.path.join(_BASE, "data", "abac_dataset", "abac_officers.csv")


def _load_officers() -> dict[str, dict]:
    officers = {}
    with open(_OFFICERS_CSV, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            officers[row["officer_id"].strip()] = {
                "officer_id": row["officer_id"].strip(),
                "name": row["name"].strip(),
                "role": row["role"].strip(),
                "department": row["department"].strip(),
            }
    return officers


class AccessRequestCreate(BaseModel):
    case_id: str
    requesting_officer_id: str
    reason: str


class AccessRequestOut(BaseModel):
    request_id: str
    case_id: str
    requesting_officer_id: str
    requesting_officer_name: str
    department: str
    reason: str
    status: str  # PENDING | APPROVED | DENIED
    timestamp: str
    decision_timestamp: Optional[str] = None


def _request_to_out(r: dict) -> AccessRequestOut:
    return AccessRequestOut(**r)


def get_approved_grants() -> set[tuple[str, str]]:
    """Expose approved grants to the cases router."""
    return _approved_grants


@router.post("", response_model=AccessRequestOut, status_code=201)
def create_access_request(body: AccessRequestCreate):
    officers = _load_officers()
    oid = body.requesting_officer_id.strip().upper()
    if oid not in officers:
        raise HTTPException(status_code=404, detail="Requesting officer not found.")

    officer = officers[oid]
    request_id = f"AR-{uuid.uuid4().hex[:6].upper()}"
    now = datetime.utcnow().isoformat() + "Z"

    record = {
        "request_id": request_id,
        "case_id": body.case_id.strip().upper(),
        "requesting_officer_id": oid,
        "requesting_officer_name": officer["name"],
        "department": officer["department"],
        "reason": body.reason.strip(),
        "status": "PENDING",
        "timestamp": now,
        "decision_timestamp": None,
    }
    _access_requests[request_id] = record
    return _request_to_out(record)


@router.get("", response_model=list[AccessRequestOut])
def list_access_requests():
    return [_request_to_out(r) for r in _access_requests.values()]


@router.post("/{request_id}/approve", response_model=AccessRequestOut)
def approve_request(request_id: str):
    if request_id not in _access_requests:
        raise HTTPException(status_code=404, detail="Access request not found.")
    req = _access_requests[request_id]
    if req["status"] != "PENDING":
        raise HTTPException(status_code=400, detail=f"Request is already {req['status']}.")
    req["status"] = "APPROVED"
    req["decision_timestamp"] = datetime.utcnow().isoformat() + "Z"
    # Grant the requesting officer access to the case
    _approved_grants.add((req["requesting_officer_id"], req["case_id"]))
    return _request_to_out(req)


@router.post("/{request_id}/deny", response_model=AccessRequestOut)
def deny_request(request_id: str):
    if request_id not in _access_requests:
        raise HTTPException(status_code=404, detail="Access request not found.")
    req = _access_requests[request_id]
    if req["status"] != "PENDING":
        raise HTTPException(status_code=400, detail=f"Request is already {req['status']}.")
    req["status"] = "DENIED"
    req["decision_timestamp"] = datetime.utcnow().isoformat() + "Z"
    return _request_to_out(req)
