"""
ABAC Auth Router - Officer login via officer_id only.
Validates officer against abac_officers.csv.
"""
import csv
import os
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

# Resolve CSV path relative to project root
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


class LoginRequest(BaseModel):
    officer_id: str


class LoginResponse(BaseModel):
    officer_id: str
    name: str
    role: str
    department: str
    message: str


@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest):
    officers = _load_officers()
    oid = body.officer_id.strip().upper()
    if oid not in officers:
        raise HTTPException(status_code=401, detail=f"Officer ID '{oid}' not found. Access denied.")
    officer = officers[oid]
    return LoginResponse(
        officer_id=officer["officer_id"],
        name=officer["name"],
        role=officer["role"],
        department=officer["department"],
        message="Login successful.",
    )
