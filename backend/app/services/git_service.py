import logging
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

# Strict allowlist for GitHub owner/repo names to prevent path traversal or argument injection
REPO_NAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
SHA_PATTERN = re.compile(r"^[0-9a-fA-F]{7,40}$")


@dataclass(frozen=True)
class ClonedWorkspace:
    job_id: str
    repo_dir: Path
    diff_text: str


class GitServiceError(Exception):
    """Raised when repository cloning or diff extraction fails."""


def _run_git(args: list[str], cwd: Path | None = None, timeout: int = 60) -> str:
    """
    Executes a git command safely without shell=True.
    """
    cmd = ["git", *args]
    try:
        result = subprocess.run(
            cmd,
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=True,
            shell=False,
        )
        return result.stdout
    except subprocess.TimeoutExpired as exc:
        raise GitServiceError(f"Git command timed out: {' '.join(cmd)}") from exc
    except subprocess.CalledProcessError as exc:
        # Redact token if present in stderr
        sanitized_err = exc.stderr.replace(settings.github_token, "***") if settings.github_token else exc.stderr
        raise GitServiceError(f"Git command failed ({exc.returncode}): {sanitized_err.strip()}") from exc


def validate_repo_and_shas(repo_full_name: str, base_sha: str, head_sha: str) -> None:
    if not REPO_NAME_PATTERN.match(repo_full_name):
        raise GitServiceError(f"Invalid repository name: {repo_full_name}")
    if not SHA_PATTERN.match(base_sha) or not SHA_PATTERN.match(head_sha):
        raise GitServiceError("Invalid commit SHA format.")


def prepare_pr_workspace(
    job_id: str,
    repo_full_name: str,
    pr_number: int,
    base_sha: str,
    head_sha: str,
) -> ClonedWorkspace:
    """
    Clones the repository into an isolated job directory, pins both base and head commits,
    and extracts the unified diff.
    """
    validate_repo_and_shas(repo_full_name, base_sha, head_sha)

    base_dir = settings.workspace_base_dir.resolve()
    job_dir = (base_dir / job_id).resolve()

    # Path traversal check: ensure job_dir stays strictly inside base_dir
    if base_dir not in job_dir.parents:
        raise GitServiceError("Resolved workspace path escapes base directory.")

    if job_dir.exists():
        shutil.rmtree(job_dir)
    job_dir.mkdir(parents=True, exist_ok=True)

    repo_dir = job_dir / "repo"

    if settings.github_token:
        clone_url = f"https://x-access-token:{settings.github_token}@github.com/{repo_full_name}.git"
    else:
        clone_url = f"https://github.com/{repo_full_name}.git"

    logger.info("[%s] Cloning %s into %s", job_id, repo_full_name, repo_dir)
    _run_git(["clone", "--no-checkout", clone_url, str(repo_dir)])

    # Fetch the specific PR head ref and base commit so both SHAs exist locally
    _run_git(["fetch", "origin", f"pull/{pr_number}/head", base_sha], cwd=repo_dir)

    # Checkout the exact head commit (detached HEAD pinned to head_sha)
    _run_git(["checkout", "--force", head_sha], cwd=repo_dir)

    # Extract unified diff between base_sha and head_sha
    diff_text = _run_git(["diff", "--unified=3", base_sha, head_sha], cwd=repo_dir)
    logger.info("[%s] Extracted diff (%d characters)", job_id, len(diff_text))

    return ClonedWorkspace(job_id=job_id, repo_dir=repo_dir, diff_text=diff_text)