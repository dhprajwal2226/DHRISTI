from fastapi import HTTPException, Request
from sqlalchemy import or_, false
from sqlalchemy.orm import Session

from app.models.domain import Case, RoleEnum, User
from app.services.audit_service import audit_service

FULL_ACCESS_ROLES = (RoleEnum.ADMIN, RoleEnum.SUPERVISOR)


def can_access_case(user: User, case: Case) -> bool:
    # ADMIN / SUPERVISOR: all cases
    if user.role in FULL_ACCESS_ROLES:
        return True
    profile = user.officer_profile
    # SO: only cases of their own station
    if user.role == RoleEnum.SO:
        return (
            profile is not None
            and profile.station_id is not None
            and case.station_id == profile.station_id
        )
    # IO: cases they created, or are assigned to
    if user.role == RoleEnum.IO:
        if case.created_by_id == user.id:
            return True
        return profile is not None and case.investigating_officer_id == profile.id
    return False


def filter_visible_cases(query, user: User):
    # Same rules as can_access_case, as a database filter for list/search.
    if user.role in FULL_ACCESS_ROLES:
        return query
    profile = user.officer_profile
    if user.role == RoleEnum.SO:
        if profile is not None and profile.station_id is not None:
            return query.filter(Case.station_id == profile.station_id)
        return query.filter(false())
    if user.role == RoleEnum.IO:
        cond = Case.created_by_id == user.id
        if profile is not None:
            cond = or_(cond, Case.investigating_officer_id == profile.id)
        return query.filter(cond)
    return query.filter(false())


def authorize_case_or_404(db: Session, case, user: User, req: Request, what: str = "access"):
    # Missing case and forbidden case both give the same 404, so existence is not leaked.
    # Real denials are audited (and committed, because the 404 would roll them back).
    if case is not None and can_access_case(user, case):
        return
    if case is not None:
        audit_service.record_event(
            db=db,
            action="ACCESS_DENIED",
            user=user,
            case_id=case.case_id_display,
            result="FAILED",
            description=f"Denied {what} on case {case.case_id_display}",
            ip_address=req.client.host if req.client else None,
            user_agent=req.headers.get("user-agent"),
        )
        db.commit()
    raise HTTPException(status_code=404, detail="Case not found")
