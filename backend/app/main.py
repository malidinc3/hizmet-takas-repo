from fastapi import FastAPI

app = FastAPI(title="MIS 411 Service Exchange", version="0.1.0")


@app.get("/health", tags=["Health"])
def health() -> dict[str, str]:
    """Liveness only; does not check database connectivity."""
    return {"status": "ok"}
