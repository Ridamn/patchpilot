from typing import TypedDict

from app.agent.schemas import BugFinding, VerificationStatus


class AgentState(TypedDict):
    job_id: str
    repo_full_name: str
    repo_dir: str
    diff_text: str
    ast_context: str

    # Investigation outputs
    bug_found: bool
    findings: list[BugFinding]
    review_summary: str

    # Patch & Verification loop state
    proposed_patch: str | None
    patch_explanation: str | None
    patch_syntax_valid: bool
    verification_status: VerificationStatus
    test_logs: str | None
    retry_count: int
    max_retries: int