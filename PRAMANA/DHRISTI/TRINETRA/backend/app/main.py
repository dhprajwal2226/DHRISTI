from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging

from db.init_db import create_tables
from auth.router import router as auth_router
from nexus.router import router as nexus_router
from audit.router import router as audit_router
from ingestion.router import router as ingestion_router
from cases.router import router as cases_router
from entities.router import router as entities_router
from access.router import router as access_router

app = FastAPI(title="TRINETRA Nexus Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def on_startup():
    await create_tables()

app.include_router(auth_router)
app.include_router(nexus_router)
app.include_router(audit_router)
app.include_router(ingestion_router)
app.include_router(cases_router)
app.include_router(entities_router)
app.include_router(access_router)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )
