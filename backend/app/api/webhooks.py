import hashlib
import hmac
import json
import logging
import uuid
from typing import Any
from urllib.parse import parse_qs

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.core.database import get_db
from app.core.redis_client import enqueue_review_job, publish_job_event
from app.models.job import JobStatus, ReviewJob

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/webhook", tags=["Webhooks"])


class WebhookAckResponse(BaseModel):
    status: str
    message: str
    job_id: str | None = None
    pr_number: int | None = None
    head_sha: str | None = None


def verify_github_signature(payload_body: bytes, signature_header: str | None) -> bool:
    """
    Validates the X-Hub-Signature-256 header sent by GitHub using HMAC SHA-256.
    """
    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected_signature = (
        "sha256="
        + hmac.new(
            key=settings.github_webhook_secret.encode("utf-8"),
            msg=payload_body,
            digestmod=hashlib.sha256,
        ).hexdigest()
    )

    return hmac.compare_digest(expected_signature, signature_header)


@router.post(
    "/github",
    response_model=WebhookAckResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def github_webhook(
    request: Request,
    db: Session = Depends(get_db),
    x_github_event: str | None = Header(default=None),
    x_hub_signature_256: str | None = Header(default=None),
) -> WebhookAckResponse:
    raw_body = await request.body()

    if not verify_github_signature(raw_body, x_hub_signature_256):
        logger.warning("Rejected webhook request due to invalid signature.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid X-Hub-Signature-256 header.",
        )

    if x_github_event != "pull_request":
        return WebhookAckResponse(
            status="ignored",
            message=f"Event '{x_github_event}' is not handled.",
        )

    content_type = request.headers.get("content-type", "")
    if "application/x-www-form-urlencoded" in content_type or raw_body.startswith(b"payload="):
        form_data = parse_qs(raw_body.decode("utf-8"))
        payload_str = form_data.get("payload", ["{}"])[0]
        payload: dict[str, Any] = json.loads(payload_str)
    else:
        payload = json.loads(raw_body.decode("utf-8"))
    action = payload.get("action")

    if action not in {"opened", "synchronize"}:
        return WebhookAckResponse(
            status="ignored",
            message=f"Pull request action '{action}' is not handled.",
        )

    repo_full_name = payload["repository"]["full_name"]
    pr_number = payload["pull_request"]["number"]
    base_sha = payload["pull_request"]["base"]["sha"]
    head_sha = payload["pull_request"]["head"]["sha"]

    # Idempotency check: avoid re-queuing the exact same commit if already active/done
    existing_stmt = select(ReviewJob).where(
        ReviewJob.repo_full_name == repo_full_name,
        ReviewJob.pr_number == pr_number,
        ReviewJob.head_sha == head_sha,
        ReviewJob.status != JobStatus.FAILED,
    )
    existing_job = db.scalar(existing_stmt)
    if existing_job:
        logger.info(
            "[%s] Duplicate webhook ignored for %s#%s @ %s",
            existing_job.id,
            repo_full_name,
            pr_number,
            head_sha[:7],
        )
        return WebhookAckResponse(
            status="duplicate",
            message=f"Review already {existing_job.status.value} for {repo_full_name}#{pr_number}",
            job_id=existing_job.id,
            pr_number=pr_number,
            head_sha=head_sha,
        )

    job_id = f"job_{uuid.uuid4().hex[:12]}"
    new_job = ReviewJob(
        id=job_id,
        repo_full_name=repo_full_name,
        pr_number=pr_number,
        base_sha=base_sha,
        head_sha=head_sha,
        status=JobStatus.QUEUED,
    )
    db.add(new_job)
    db.commit()

    enqueue_review_job(job_id)
    publish_job_event(job_id, JobStatus.QUEUED.value, "Job queued for review.")

    logger.info(
        "[%s] Persisted & enqueued PR #%s on %s (base=%s, head=%s)",
        job_id,
        pr_number,
        repo_full_name,
        base_sha[:7],
        head_sha[:7],
    )

    return WebhookAckResponse(
        status="accepted",
        message=f"Queued review for {repo_full_name}#{pr_number}",
        job_id=job_id,
        pr_number=pr_number,
        head_sha=head_sha,
    )