import re
from dataclasses import dataclass, field

import networkx as nx

from app.ast_engine.models import CodeSymbol

DIFF_FILE_HEADER = re.compile(r"^\+\+\+ b/(.+)$")
DIFF_HUNK_HEADER = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@")


@dataclass
class ContextSlice:
    """
    The minimal, dependency-aware code context assembled for the AI agent.
    """
    changed_symbols: list[CodeSymbol] = field(default_factory=list)
    callers: list[CodeSymbol] = field(default_factory=list)
    callees: list[CodeSymbol] = field(default_factory=list)
    related_tests: list[CodeSymbol] = field(default_factory=list)

    def to_prompt_context(self) -> str:
        """
        Formats the sliced symbols into a clean, structured block for the LLM.
        """
        sections: list[str] = []

        def _format_group(title: str, symbols: list[CodeSymbol]) -> None:
            if not symbols:
                return
            sections.append(f"### {title}")
            for sym in symbols:
                sections.append(
                    f"- **{sym.symbol_id}** (lines {sym.start_line}-{sym.end_line}):\n"
                    f"```python\n{sym.source_code}\n```"
                )

        _format_group("Modified Symbols (Directly Changed in PR)", self.changed_symbols)
        _format_group("Direct Callers (Upstream Functions Depending on Modified Code)", self.callers)
        _format_group("Direct Callees (Downstream Helpers Invoked by Modified Code)", self.callees)
        _format_group("Related Test Functions", self.related_tests)

        return "\n\n".join(sections) if sections else "No Python symbols intersected the PR diff."


def extract_changed_line_ranges(diff_text: str) -> dict[str, list[tuple[int, int]]]:
    """
    Parses a unified git diff and returns {relative_file_path: [(start_line, end_line), ...]}.
    """
    changed_ranges: dict[str, list[tuple[int, int]]] = {}
    current_file: str | None = None

    for line in diff_text.splitlines():
        file_match = DIFF_FILE_HEADER.match(line)
        if file_match:
            current_file = file_match.group(1)
            changed_ranges.setdefault(current_file, [])
            continue

        hunk_match = DIFF_HUNK_HEADER.match(line)
        if hunk_match and current_file:
            start_line = int(hunk_match.group(1))
            line_count = int(hunk_match.group(2)) if hunk_match.group(2) is not None else 1
            if line_count == 0:
                # Pure deletion hunk; still mark the anchor line so enclosing function is inspected
                changed_ranges[current_file].append((start_line, start_line))
            else:
                changed_ranges[current_file].append((start_line, start_line + line_count - 1))

    return changed_ranges


def slice_dependency_context(
    graph: nx.DiGraph,
    diff_text: str,
    min_confidence: float = 0.5,
) -> ContextSlice:
    """
    Identifies symbols modified by the diff and extracts their 1-hop callers,
    1-hop callees, and test coverage from the dependency graph.
    """
    changed_ranges = extract_changed_line_ranges(diff_text)
    changed_ids: set[str] = set()

    # 1. Find all function/method symbols intersecting modified line ranges
    for node_id, data in graph.nodes(data=True):
        sym: CodeSymbol = data["symbol"]
        if sym.kind == "class":
            continue  # Prefer granular methods/functions over entire class bodies
        file_ranges = changed_ranges.get(sym.file_path, [])
        for r_start, r_end in file_ranges:
            if sym.start_line <= r_end and sym.end_line >= r_start:
                changed_ids.add(node_id)
                break

    caller_ids: set[str] = set()
    callee_ids: set[str] = set()
    test_ids: set[str] = set()

    # 2. Traverse 1-hop upstream (callers) and 1-hop downstream (callees)
    for cid in changed_ids:
        for pred, _, edge_data in graph.in_edges(cid, data=True):
            if edge_data.get("relation") == "CALLS" and edge_data.get("confidence", 0.0) >= min_confidence:
                if pred not in changed_ids:
                    pred_sym: CodeSymbol = graph.nodes[pred]["symbol"]
                    if pred_sym.name.startswith("test_") or "tests/" in pred_sym.file_path:
                        test_ids.add(pred)
                    else:
                        caller_ids.add(pred)

        for _, succ, edge_data in graph.out_edges(cid, data=True):
            if edge_data.get("relation") == "CALLS" and edge_data.get("confidence", 0.0) >= min_confidence:
                if succ not in changed_ids:
                    callee_ids.add(succ)

    return ContextSlice(
        changed_symbols=[graph.nodes[nid]["symbol"] for nid in sorted(changed_ids)],
        callers=[graph.nodes[nid]["symbol"] for nid in sorted(caller_ids)],
        callees=[graph.nodes[nid]["symbol"] for nid in sorted(callee_ids)],
        related_tests=[graph.nodes[nid]["symbol"] for nid in sorted(test_ids)],
    )