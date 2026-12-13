import logging
import re
from dataclasses import dataclass

import httpx

from app.config import settings

logger = logging.getLogger("patchpilot.github")

FILE_HEADER_RE = re.compile(r"^\+\+\+ b/(.+)$")
HUNK_HEADER_RE = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")


@dataclass(frozen=True)
class DiffSuggestionHunk:
    file_path: str
    start_line: int
    end_line: int
    replacement_code: str


def parse_patch_into_suggestions(unified_diff: str) -> list[DiffSuggestionHunk]:
    """
    Converts a verified unified diff into structured file/line suggestion hunks
    suitable for GitHub's Pull Request Review API.
    """
    suggestions: list[DiffSuggestionHunk] = []
    current_file: str | None = None
    lines = unified_diff.splitlines()
    idx = 0

    while idx < len(lines):
        line = lines[idx]
        file_match = FILE_HEADER_RE.match(line)
        if file_match:
            current_file = file_match.group(1)
            idx += 1
            continue

        hunk_match = HUNK_HEADER_RE.match(line)
        if hunk_match and current_file:
            old_start = int(hunk_match.group(1))
            idx += 1

            # Walk the hunk body to isolate the contiguous modified block
            current_old_line = old_start
            mod_start: int | None = None
            mod_end: int | None = None
            replacement_lines: list[str] = []

            while idx < len(lines) and not lines[idx].startswith(("@@ ", "--- ", "+++ ", "diff --git")):
                hline = lines[idx]
                if hline.startswith("-"):
                    if mod_start is None:
                        mod_start = current_old_line
                    mod_end = current_old_line
                    current_old_line += 1
                elif hline.startswith("+"):
                    if mod_start is None:
                        mod_start = current_old_line
                        mod_end = current_old_line
                    replacement_lines.append(hline[1:])
                elif hline.startswith(" "):
                    # Flush if we already collected a contiguous edit block
                    if mod_start is not None and mod_end is not None:
                        suggestions.append(
                            DiffSuggestionHunk(
                                file_path=current_file,
                                start_line=mod_start,
                                end_line=mod_end,
                                replacement_code="\n".join(replacement_lines),
                            )
                        )
                        mod_start = None
                        mod_end = None
                        replacement_lines = []
                    current_old_line += 1
                idx += 1

            if mod_start is not None and mod_end is not None:
                suggestions.append(
                    DiffSuggestionHunk(
                        file_path=current_file,
                        start_line=mod_start,
                        end_line=mod_end,
                        replacement_code="\n".join(replacement_lines),
                    )
                )
            continue

        idx += 1

    return suggestions


def post_verified_pr_review(
    repo_full_name: str,
    pr_number: int,
    head_sha: str,
    review_summary: str,
    findings: list[dict],
    verified_patch: str,
) -> bool:
    """
    Posts an evidence-backed Pull Request review with inline GitHub suggestion blocks.
    Returns True if posted successfully, False if skipped or rejected by GitHub.
    """
    if not settings.github_token:
        logger.info("GITHUB_TOKEN not configured; skipping live GitHub PR comment post.")
        return False

    hunks = parse_patch_into_suggestions(verified_patch)
    if not hunks:
        logger.warning("No valid suggestion hunks parsed from verified patch; skipping GitHub post.")
        return False

    findings_bullets = "\n".join(
        f"- **[{f.get('severity', 'medium').upper()}] `{f.get('file_path')}:{f.get('line_number')}` — {f.get('title')}**: {f.get('root_cause')}"
        for f in findings
    )

    review_body = (
        "### PatchPilot Automated Review (Sandbox Verified)\n\n"
        f"{review_summary}\n\n"
        f"**Identified Issues:**\n{findings_bullets}\n\n"
        "> *Every suggestion below was applied to an isolated copy of this commit and passed `pytest` inside a network-isolated Docker sandbox.*"
    )

    comments_payload: list[dict] = []
    for hunk in hunks:
        suggestion_md = (
            "**PatchPilot Verified Fix:**\n"
            f"```suggestion\n{hunk.replacement_code}\n```"
        )
        comment_obj: dict = {
            "path": hunk.file_path,
            "line": hunk.end_line,
            "side": "RIGHT",
            "body": suggestion_md,
        }
        if hunk.start_line < hunk.end_line:
            comment_obj["start_line"] = hunk.start_line
            comment_obj["start_side"] = "RIGHT"
        comments_payload.append(comment_obj)

    url = f"[https://api.github.com/repos/](https://api.github.com/repos/){repo_full_name}/pulls/{pr_number}/reviews"
    headers = {
        "Authorization": f"Bearer {settings.github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    payload = {
        "commit_id": head_sha,
        "body": review_body,
        "event": "COMMENT",  # Never auto-approve or auto-merge without human sign-off
        "comments": comments_payload,
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code in {200, 201}:
                logger.info("Posted verified PR review to %s#%s!", repo_full_name, pr_number)
                return True
            logger.error(
                "GitHub API rejected review post (%s): %s",
                resp.status_code,
                resp.text[:400],
            )
            return False
    except httpx.HTTPError as exc:
        logger.error("HTTP error posting review to GitHub: %s", exc)
        return False