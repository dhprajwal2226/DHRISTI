from fastapi import FastAPI

app = FastAPI(
    title="TRINETRA API",
    version="0.1.0",
    description="Authorized investigation-intelligence API",
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "trinetra"}
