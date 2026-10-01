from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


from app.audit.routes import router as audit_router
from app.audit.test_routes import router as test_router
from app.cases.routes import router as cases_router


app = FastAPI(
    title="TRINETRA API",
    version="0.1.0",
    description="Authorized investigation-intelligence API",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(audit_router)
app.include_router(test_router)
app.include_router(cases_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "trinetra"}