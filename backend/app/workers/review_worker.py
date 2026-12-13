import logging
import shutil
import time
import redis.exceptions
from typing import Any

from app.agent.graph import build_agent_graph
from app.ast_engine.graph_builder import DependencyGraphBuilder
from app.ast_engine.slicer import slice_dependency_context
from app.core.database import Base, SessionLocal, engine
from app.core.redis_client import REVIEW_QUEUE_KEY, get_redis_client, publish_job_event
from app.github.client import post_verified_pr_review
from app.models.job import JobStatus, ReviewJob
from app.services.git_service import GitServiceError, prepare_pr_workspace

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("patchpilot.worker")


def update_job_record(
    job_id: str,
    status: JobStatus,
    message: str,
    **fields: Any,
) -> None:
    with SessionLocal() as db:
        job = db.get(ReviewJob, job_id)
        if not job:
            return
        job.status = status
        for key, value in fields.items():
            setattr(job, key, value)
        db.commit()

    publish_job_event(job_id, status.value, message)


def process_job(job_id: str) -> None:
    with SessionLocal() as db:
        job = db.get(ReviewJob, job_id)
        if not job:
            logger.error("[%s] Job not found in PostgreSQL.", job_id)
            return
        repo_full_name = job.repo_full_name
        pr_number = job.pr_number
        base_sha = job.base_sha
        head_sha = job.head_sha

    workspace = None
    try:
        # 1. Clone & Extract Diff
        update_job_record(job_id, JobStatus.CLONING, f"Cloning {repo_full_name}@{head_sha[:7]}...")
        workspace = prepare_pr_workspace(
            job_id=job_id,
            repo_full_name=repo_full_name,
            pr_number=pr_number,
            base_sha=base_sha,
            head_sha=head_sha,
        )

        # 2. Build AST Dependency Graph & Slice Context
        update_job_record(
            job_id,
            JobStatus.ANALYZING,
            "Building AST dependency graph and slicing affected symbols...",
            diff_text=workspace.diff_text,
        )
        graph = DependencyGraphBuilder().build_from_repo(workspace.repo_dir)
        context_slice = slice_dependency_context(graph, workspace.diff_text)

        graph_stats = {
            "total_nodes": graph.number_of_nodes(),
            "total_edges": graph.number_of_edges(),
            "changed_symbols": [s.symbol_id for s in context_slice.changed_symbols],
            "callers": [s.symbol_id for s in context_slice.callers],
            "callees": [s.symbol_id for s in context_slice.callees],
            "related_tests": [s.symbol_id for s in context_slice.related_tests],
        }

        # 3. Run LangGraph Agent + Isolated Docker Verification Loop
        update_job_record(
            job_id,
            JobStatus.VERIFYING,
            "Investigating bugs and running sandbox verification...",
            graph_stats_json=graph_stats,
        )
        agent_app = build_agent_graph()
        final_state = agent_app.invoke({
            "job_id": job_id,
            "repo_full_name": repo_full_name,
            "repo_dir": str(workspace.repo_dir),
            "diff_text": workspace.diff_text,
            "ast_context": context_slice.to_prompt_context(),
            "bug_found": False,
            "findings": [],
            "review_summary": "",
            "proposed_patch": None,
            "patch_explanation": None,
            "patch_syntax_valid": False,
            "verification_status": "PENDING",
            "test_logs": None,
            "retry_count": 0,
            "max_retries": 3,
        })

        findings_dicts = [f.model_dump() for f in final_state.get("findings", [])]
        verification_status = final_state.get("verification_status", "INCONCLUSIVE")
        proposed_patch = final_state.get("proposed_patch")
        review_summary = final_state.get("review_summary", "")

        # 4. Post inline suggestion to GitHub ONLY if VERIFIED
        github_posted = False
        if verification_status == "VERIFIED" and proposed_patch:
            github_posted = post_verified_pr_review(
                repo_full_name=repo_full_name,
                pr_number=pr_number,
                head_sha=head_sha,
                review_summary=review_summary,
                findings=findings_dicts,
                verified_patch=proposed_patch,
            )

        update_job_record(
            job_id,
            JobStatus.COMPLETED,
            f"Review finished with verification status: {verification_status}",
            verification_status=verification_status,
            review_summary=review_summary,
            findings_json=findings_dicts,
            proposed_patch=proposed_patch,
            test_logs=final_state.get("test_logs"),
            github_posted=github_posted,
        )
        logger.info("[%s] Job completed (verification=%s).", job_id, verification_status)

    except GitServiceError as exc:
        logger.error("[%s] Git ingestion error: %s", job_id, exc)
        update_job_record(
            job_id,
            JobStatus.FAILED,
            "Repository ingestion failed.",
            error_message=str(exc),
        )
    except Exception as exc:
        logger.exception("[%s] Unexpected worker error: %s", job_id, exc)
        update_job_record(
            job_id,
            JobStatus.FAILED,
            "Unexpected worker failure.",
            error_message=str(exc),
        )
    finally:
        # Clean up cloned repository workspace to prevent disk exhaustion
        if workspace is not None:
            shutil.rmtree(workspace.repo_dir.parent, ignore_errors=True)


def run_worker() -> None:
    Base.metadata.create_all(bind=engine)
    redis_client = get_redis_client(socket_timeout=10.0)
    logger.info("PatchPilot Worker started. Waiting for jobs on '%s'...", REVIEW_QUEUE_KEY)

    while True:
        try:
            # BLPOP waits up to 5s while socket_timeout is 10s so idle polls never race
            item = redis_client.blpop(REVIEW_QUEUE_KEY, timeout=5)
            if item is None:
                continue
            _, job_id = item
            logger.info("[%s] Picked up job from Redis queue.", job_id)
            process_job(job_id)
        except redis.exceptions.TimeoutError:
            continue
        except KeyboardInterrupt:
            logger.info("Worker shutting down gracefully.")
            break
        except Exception as exc:
            logger.error("Redis connection error in worker loop: %s. Retrying in 3s...", exc)
            time.sleep(3)


if __name__ == "__main__":
    run_worker()