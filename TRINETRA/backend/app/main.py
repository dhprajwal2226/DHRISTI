from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .auth import router as auth_module
from .cases import router as cases_module
from .access_requests import router as access_requests_module

app = FastAPI(
    title="TRINETRA API",
    version="0.1.0",
    description="Authorized investigation-intelligence API with ABAC engine",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_module.router, prefix="/auth", tags=["auth"])
app.include_router(cases_module.router, prefix="/cases", tags=["cases"])
app.include_router(access_requests_module.router, prefix="/access-requests", tags=["access_requests"])


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "trinetra"}
