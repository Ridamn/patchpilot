import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

from app.agent.graph import build_agent_graph
from app.ast_engine.graph_builder import DependencyGraphBuilder
from app.ast_engine.slicer import slice_dependency_context


@dataclass
class BenchmarkCase:
    name: str
    target_file: str
    expected_line: int
    buggy_code: str


BASE_FILES: dict[str, str] = {
    "utils.py": (
        "def sanitize_currency(amount: float) -> float:\n"
        "    return round(max(0.0, amount), 2)\n\n"
        "def format_receipt_id(user_id: int, seq: int) -> str:\n"
        "    return f'RCPT-{user_id}-{seq:04d}'\n"
    ),
    "auth_service.py": (
        "def extract_bearer_token(header: str | None) -> str:\n"
        "    if not header or not header.startswith('Bearer '):\n"
        "        return ''\n"
        "    return header.split(' ', 1)[1].strip()\n"
    ),
    "inventory_service.py": (
        "def can_reserve_stock(available: int, requested: int) -> bool:\n"
        "    if requested <= 0:\n"
        "        return False\n"
        "    return available >= requested\n"
    ),
    "billing_service.py": (
        "from utils import sanitize_currency\n\n"
        "def average_discount(discounts: list[float]) -> float:\n"
        "    if not discounts:\n"
        "        return 0.0\n"
        "    return sanitize_currency(sum(discounts) / len(discounts))\n\n"
        "def checkout_cart(subtotal: float, discounts: list[float]) -> float:\n"
        "    avg = average_discount(discounts)\n"
        "    return sanitize_currency(subtotal - avg)\n"
    ),
    "test_suite.py": (
        "from auth_service import extract_bearer_token\n"
        "from billing_service import average_discount, checkout_cart\n"
        "from inventory_service import can_reserve_stock\n\n"
        "def test_billing_empty_discounts():\n"
        "    assert average_discount([]) == 0.0\n"
        "    assert checkout_cart(100.0, []) == 100.0\n\n"
        "def test_inventory_exact_boundary():\n"
        "    assert can_reserve_stock(5, 5) is True\n"
        "    assert can_reserve_stock(4, 5) is False\n\n"
        "def test_auth_missing_header():\n"
        "    assert extract_bearer_token(None) == ''\n"
        "    assert extract_bearer_token('Bearer abc123') == 'abc123'\n"
    ),
}

BENCHMARK_CASES: list[BenchmarkCase] = [
    BenchmarkCase(
        name="1. ZeroDivisionError in average_discount",
        target_file="billing_service.py",
        expected_line=4,
        buggy_code=(
            "from utils import sanitize_currency\n\n"
            "def average_discount(discounts: list[float]) -> float:\n"
            "    return sanitize_currency(sum(discounts) / len(discounts))\n\n"
            "def checkout_cart(subtotal: float, discounts: list[float]) -> float:\n"
            "    avg = average_discount(discounts)\n"
            "    return sanitize_currency(subtotal - avg)\n"
        ),
    ),
    BenchmarkCase(
        name="2. Off-by-one boundary error in can_reserve_stock",
        target_file="inventory_service.py",
        expected_line=4,
        buggy_code=(
            "def can_reserve_stock(available: int, requested: int) -> bool:\n"
            "    if requested <= 0:\n"
            "        return False\n"
            "    return available > requested\n"
        ),
    ),
    BenchmarkCase(
        name="3. NoneType AttributeError in extract_bearer_token",
        target_file="auth_service.py",
        expected_line=2,
        buggy_code=(
            "def extract_bearer_token(header: str | None) -> str:\n"
            "    if not header.startswith('Bearer '):\n"
            "        return ''\n"
            "    return header.split(' ', 1)[1].strip()\n"
        ),
    ),
]


def _setup_temp_repo(case: BenchmarkCase) -> tuple[Path, str]:
    repo_dir = Path(tempfile.mkdtemp(prefix="patchpilot_bench_"))
    subprocess.run(["git", "init"], cwd=repo_dir, capture_output=True, check=True)
    subprocess.run(["git", "config", "user.email", "bench@patchpilot.dev"], cwd=repo_dir, check=True)
    subprocess.run(["git", "config", "user.name", "Benchmark"], cwd=repo_dir, check=True)

    for rel_path, content in BASE_FILES.items():
        (repo_dir / rel_path).write_text(content, encoding="utf-8")

    subprocess.run(["git", "add", "."], cwd=repo_dir, capture_output=True, check=True)
    subprocess.run(["git", "commit", "-m", "base commit"], cwd=repo_dir, capture_output=True, check=True)

    # Introduce the buggy PR commit
    (repo_dir / case.target_file).write_text(case.buggy_code, encoding="utf-8")
    subprocess.run(["git", "commit", "-am", f"PR: {case.name}"], cwd=repo_dir, capture_output=True, check=True)

    diff_text = subprocess.check_output(["git", "diff", "HEAD~1", "HEAD"], cwd=repo_dir, text=True)
    return repo_dir, diff_text


def run_benchmark() -> None:
    print("=" * 72)
    print("PatchPilot Evaluation Benchmark (AST Slicing + LangGraph + Docker Sandbox)")
    print("=" * 72)

    agent_app = build_agent_graph()
    results = []

    for idx, case in enumerate(BENCHMARK_CASES, start=1):
        repo_dir, diff_text = _setup_temp_repo(case)
        try:
            full_repo_chars = sum(
                len(p.read_text(encoding="utf-8")) for p in repo_dir.glob("*.py")
            )

            t0 = time.perf_counter()
            graph = DependencyGraphBuilder().build_from_repo(repo_dir)
            context_slice = slice_dependency_context(graph, diff_text)
            sliced_context = context_slice.to_prompt_context()
            sliced_chars = len(sliced_context)

            reduction_pct = max(0.0, (1.0 - (sliced_chars / full_repo_chars)) * 100)

            final_state = agent_app.invoke({
                "job_id": f"bench_{idx}",
                "repo_full_name": "benchmark/repo",
                "repo_dir": str(repo_dir),
                "diff_text": diff_text,
                "ast_context": sliced_context,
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
            elapsed = round(time.perf_counter() - t0, 2)

            findings = final_state.get("findings", [])
            localized = any(
                f.file_path == case.target_file and abs(f.line_number - case.expected_line) <= 2
                for f in findings
            )
            verified = final_state.get("verification_status") == "VERIFIED"
            retries = final_state.get("retry_count", 0)

            results.append({
                "name": case.name,
                "localized": localized,
                "verified": verified,
                "retries": retries,
                "reduction_pct": reduction_pct,
                "elapsed": elapsed,
            })

            print(f"\n[{case.name}]")
            print(f"  Context Size : {sliced_chars} chars vs {full_repo_chars} full-repo ({reduction_pct:.1f}% reduction)")
            print(f"  Localized    : {localized} | Sandbox Verified: {verified} | Attempts: {retries} | Time: {elapsed}s")
        finally:
            shutil.rmtree(repo_dir, ignore_errors=True)

    total = len(results)
    loc_rate = (sum(1 for r in results if r["localized"]) / total) * 100
    fix_rate = (sum(1 for r in results if r["verified"]) / total) * 100
    avg_reduction = sum(r["reduction_pct"] for r in results) / total
    avg_time = sum(r["elapsed"] for r in results) / total

    print("\n" + "=" * 72)
    print("SUMMARY METRICS")
    print("=" * 72)
    print(f"Total Evaluated PRs          : {total}")
    print(f"Bug Localization Accuracy    : {loc_rate:.1f}%")
    print(f"Sandbox Verified Fix Rate    : {fix_rate:.1f}%")
    print(f"Avg Context Size Reduction   : {avg_reduction:.1f}% vs full-repo prompt")
    print(f"Avg End-to-End Review Time   : {avg_time:.2f}s")
    print("=" * 72)


if __name__ == "__main__":
    run_benchmark()