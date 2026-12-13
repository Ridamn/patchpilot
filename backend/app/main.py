import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.api.jobs import router as jobs_router
from app.api.webhooks import router as webhooks_router
from app.core.database import Base, engine
from app.models import job  # noqa: F401

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Creating database tables if they do not exist...")
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="PatchPilot API",
    description="Autonomous Codebase Debugging & Verified PR Review Agent",
    version="0.3.0",
    lifespan=lifespan,
)

# Allow React Vite frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(webhooks_router)
app.include_router(jobs_router)


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="healthy",
        service="PatchPilot Backend",
        version="0.3.0",
    )