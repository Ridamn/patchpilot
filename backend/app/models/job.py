import enum
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Enum, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class JobStatus(str, enum.Enum):
    QUEUED = "QUEUED"
    CLONING = "CLONING"
    ANALYZING = "ANALYZING"
    VERIFYING = "VERIFYING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


class ReviewJob(Base):
    __tablename__ = "review_jobs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    repo_full_name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    pr_number: Mapped[int] = mapped_column(Integer, index=True, nullable=False)
    base_sha: Mapped[str] = mapped_column(String(40), nullable=False)
    head_sha: Mapped[str] = mapped_column(String(40), index=True, nullable=False)

    status: Mapped[JobStatus] = mapped_column(
        Enum(JobStatus, name="job_status_enum"),
        default=JobStatus.QUEUED,
        nullable=False,
    )
    verification_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    review_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    findings_json: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    graph_stats_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    diff_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    proposed_patch: Mapped[str | None] = mapped_column(Text, nullable=True)
    test_logs: Mapped[str | None] = mapped_column(Text, nullable=True)
    github_posted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )