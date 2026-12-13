import asyncio
import json
from collections.abc import AsyncGenerator
from datetime import datetime
from typing import Any

import redis.asyncio as aioredis
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.core.database import SessionLocal, get_db
from app.models.job import JobStatus, ReviewJob

router = APIRouter(prefix="/jobs", tags=["Jobs"])


class JobSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    repo_full_name: str
    pr_number: int
    base_sha: str
    head_sha: str
    status: JobStatus
    verification_status: str | None
    github_posted: bool
    error_message: str | None
    created_at: datetime
    updated_at: datetime


class JobDetailResponse(JobSummaryResponse):
    review_summary: str | None
    findings_json: list[dict[str, Any]] | None
    graph_stats_json: dict[str, Any] | None
    diff_text: str | None
    proposed_patch: str | None
    test_logs: str | None


@router.get("", response_model=list[JobSummaryResponse])
def list_jobs(limit: int = 20, db: Session = Depends(get_db)) -> list[ReviewJob]:
    stmt = select(ReviewJob).order_by(ReviewJob.created_at.desc()).limit(limit)
    return list(db.scalars(stmt).all())


@router.get("/{job_id}", response_model=JobDetailResponse)
def get_job(job_id: str, db: Session = Depends(get_db)) -> ReviewJob:
    job = db.get(ReviewJob, job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job '{job_id}' not found.",
        )
    return job


@router.get("/{job_id}/stream")
async def stream_job_events(job_id: str, request: Request) -> StreamingResponse:
    """
    Streams real-time job progress via Server-Sent Events (SSE).
    Recovers current database state first so page refreshes never lose state.
    """
    with SessionLocal() as db:
        job = db.get(ReviewJob, job_id)
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Job '{job_id}' not found.",
            )
        initial_status = job.status.value

    async def event_generator() -> AsyncGenerator[str, None]:
        # 1. Emit immediate snapshot from PostgreSQL
        snapshot = json.dumps({
            "job_id": job_id,
            "status": initial_status,
            "message": f"Current status: {initial_status}",
        })
        yield f"data: {snapshot}\n\n"

        if initial_status in {JobStatus.COMPLETED.value, JobStatus.FAILED.value}:
            return

        # 2. Subscribe to live Redis Pub/Sub updates while job is running
        client = aioredis.from_url(settings.redis_url, decode_responses=True)
        pubsub = client.pubsub()
        channel = f"patchpilot:events:{job_id}"
        await pubsub.subscribe(channel)

        try:
            while True:
                if await request.is_disconnected():
                    break
                msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if msg and msg.get("type") == "message":
                    data_str = str(msg["data"])
                    yield f"data: {data_str}\n\n"
                    parsed = json.loads(data_str)
                    if parsed.get("status") in {JobStatus.COMPLETED.value, JobStatus.FAILED.value}:
                        break
                else:
                    # Send SSE heartbeat comment so proxies/browsers keep connection open
                    yield ": keep-alive\n\n"
                    await asyncio.sleep(0.5)
        finally:
            await pubsub.unsubscribe(channel)
            await pubsub.aclose()
            await client.aclose()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    )