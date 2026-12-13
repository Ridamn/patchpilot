import logging
import shutil
import subprocess
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

import docker
from docker.errors import ContainerError, DockerException, ImageNotFound

logger = logging.getLogger("patchpilot.sandbox")

SANDBOX_IMAGE = "patchpilot-sandbox:latest"


@dataclass(frozen=True)
class SandboxResult:
    patch_applied: bool
    passed: bool
    inconclusive: bool
    exit_code: int
    duration_seconds: float
    logs: str


def apply_patch_to_copy(original_repo_dir: Path, patch_diff: str) -> tuple[Path | None, str]:
    """
    Copies the clean repository to an isolated trial directory and applies the unified diff.
    Returns (patched_repo_dir, error_or_status_message).
    """
    trial_dir = original_repo_dir.parent / f"trial_{uuid.uuid4().hex[:8]}"
    shutil.copytree(original_repo_dir, trial_dir, symlinks=False)

    patch_file = trial_dir / ".patchpilot_candidate.diff"
    patch_file.write_text(patch_diff, encoding="utf-8")

    try:
        subprocess.run(
            ["git", "apply", "--whitespace=nowarn", str(patch_file)],
            cwd=str(trial_dir),
            capture_output=True,
            text=True,
            check=True,
            timeout=15,
            shell=False,
        )
        patch_file.unlink(missing_ok=True)
        return trial_dir, "Patch applied cleanly."
    except subprocess.CalledProcessError as exc:
        patch_file.unlink(missing_ok=True)
        shutil.rmtree(trial_dir, ignore_errors=True)
        error_msg = f"git apply failed (exit {exc.returncode}):\n{exc.stderr.strip()}"
        return None, error_msg


def run_tests_in_sandbox(
    original_repo_dir: Path,
    patch_diff: str,
    timeout_seconds: int = 30,
) -> SandboxResult:
    """
    Applies the candidate patch to a copy of the repository and executes pytest
    inside a hardened, network-disabled Docker container.
    """
    start_time = time.perf_counter()
    patched_dir, apply_msg = apply_patch_to_copy(original_repo_dir, patch_diff)

    if patched_dir is None:
        return SandboxResult(
            patch_applied=False,
            passed=False,
            inconclusive=False,
            exit_code=-1,
            duration_seconds=round(time.perf_counter() - start_time, 2),
            logs=apply_msg,
        )

    client = docker.from_env()
    container = None

    try:
        container = client.containers.run(
            image=SANDBOX_IMAGE,
            command=["pytest", "-v", "--tb=short"],
            volumes={
                str(patched_dir.resolve()): {
                    "bind": "/workspace",
                    "mode": "rw",
                }
            },
            working_dir="/workspace",
            user="1000:1000",
            network_mode="none",
            mem_limit="512m",
            nano_cpus=1_000_000_000,  # 1.0 CPU core max
            pids_limit=64,
            cap_drop=["ALL"],
            security_opt=["no-new-privileges"],
            environment={"PYTHONDONTWRITEBYTECODE": "1"},
            detach=True,
        )

        wait_result = container.wait(timeout=timeout_seconds)
        exit_code = int(wait_result.get("StatusCode", 1))
        raw_logs = container.logs(stdout=True, stderr=True).decode("utf-8", errors="replace")
        duration = round(time.perf_counter() - start_time, 2)

        # Truncate massive logs to protect LLM context window on retries
        trimmed_logs = raw_logs[-3000:] if len(raw_logs) > 3000 else raw_logs

        # Pytest exit codes:
        # 0 = All tests passed
        # 1 = Tests ran and failed
        # 5 = No tests were collected
        if exit_code == 0:
            return SandboxResult(
                patch_applied=True,
                passed=True,
                inconclusive=False,
                exit_code=0,
                duration_seconds=duration,
                logs=trimmed_logs,
            )
        if exit_code == 5:
            return SandboxResult(
                patch_applied=True,
                passed=False,
                inconclusive=True,
                exit_code=5,
                duration_seconds=duration,
                logs="Patch applied cleanly, but pytest collected 0 tests (exit code 5).",
            )

        return SandboxResult(
            patch_applied=True,
            passed=False,
            inconclusive=False,
            exit_code=exit_code,
            duration_seconds=duration,
            logs=trimmed_logs,
        )

    except ImageNotFound:
        return SandboxResult(
            patch_applied=True,
            passed=False,
            inconclusive=True,
            exit_code=-2,
            duration_seconds=round(time.perf_counter() - start_time, 2),
            logs=f"Sandbox image '{SANDBOX_IMAGE}' not found. Run: docker build -t {SANDBOX_IMAGE} -f docker/sandbox.Dockerfile .",
        )
    except (ContainerError, DockerException, Exception) as exc:
        if container is not None:
            try:
                container.kill()
            except Exception:
                pass
        return SandboxResult(
            patch_applied=True,
            passed=False,
            inconclusive=False,
            exit_code=-3,
            duration_seconds=round(time.perf_counter() - start_time, 2),
            logs=f"Sandbox execution error or timeout ({timeout_seconds}s): {exc}",
        )
    finally:
        if container is not None:
            try:
                container.remove(force=True)
            except Exception:
                pass
        shutil.rmtree(patched_dir, ignore_errors=True)