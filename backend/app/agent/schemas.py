from typing import Literal
from pydantic import BaseModel, Field

SeverityLevel = Literal["critical", "high", "medium", "low"]
VerificationStatus = Literal["PENDING", "VERIFIED", "REJECTED", "INCONCLUSIVE"]


class BugFinding(BaseModel):
    file_path: str = Field(description="Relative file path where the bug occurs.")
    line_number: int = Field(description="1-indexed line number in the new version of the file.")
    severity: SeverityLevel = Field(description="Severity of the bug.")
    title: str = Field(description="Short, clear title of the defect.")
    root_cause: str = Field(description="Technical explanation of why this causes a bug or vulnerability.")
    evidence: str = Field(description="Specific code path, input, or caller assumption proving the bug.")


class InvestigationResult(BaseModel):
    bug_found: bool = Field(
        description="True ONLY if there is a concrete logic error, crash, boundary bug, or security flaw."
    )
    findings: list[BugFinding] = Field(
        default_factory=list,
        description="List of concrete bugs found. Empty if bug_found is False.",
    )
    summary: str = Field(description="Brief engineering summary of the review.")


class PatchProposal(BaseModel):
    unified_diff: str = Field(
        description=(
            "A valid unified git diff (starting with --- a/<path> and +++ b/<path> and @@ hunk headers) "
            "that fixes the identified bug(s). Must apply cleanly with `git apply`."
        )
    )
    explanation: str = Field(description="Concise explanation of how the patch resolves the root cause.")
    regression_test_idea: str = Field(
        description="Description of a test case that fails before this patch and passes after."
    )