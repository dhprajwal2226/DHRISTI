from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from app.config import settings
from app.database import engine, Base, get_db
import app.models.domain
from app.api import auth, cases, evidence, integration, records, audit

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="PRAMANA Police Evidence & Case Data Collection System API",
    version="1.0.0"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # For development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Welcome to PRAMANA API"}

app.include_router(auth.router)
app.include_router(cases.router)
app.include_router(evidence.router)
app.include_router(records.router)
app.include_router(integration.router)
app.include_router(audit.router)

from app.models.domain import AuditLog, User, RoleEnum
from app.security.auth import require_roles

@app.get("/audit-logs")
def get_all_audit_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(RoleEnum.SUPERVISOR, RoleEnum.ADMIN)),
):
    return db.query(AuditLog).order_by(AuditLog.id.desc()).all()
