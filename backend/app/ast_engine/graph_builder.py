import logging
from pathlib import Path

import networkx as nx

from app.ast_engine.models import CallReference, CodeSymbol, ParsedFile
from app.ast_engine.parser import PythonAstParser

logger = logging.getLogger(__name__)

IGNORED_DIRS = {
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    ".pytest_cache",
    ".mypy_cache",
    "dist",
    "build",
}


class DependencyGraphBuilder:
    """
    Constructs a directed symbol dependency graph across a repository using NetworkX.
    """

    def __init__(self) -> None:
        self.parser = PythonAstParser()

    def build_from_repo(self, repo_root: Path) -> nx.DiGraph:
        graph = nx.DiGraph()
        parsed_files: list[ParsedFile] = []

        # 1. Parse all Python files in the repository
        for py_file in repo_root.rglob("*.py"):
            if any(part in IGNORED_DIRS for part in py_file.relative_to(repo_root).parts):
                continue
            try:
                parsed = self.parser.parse_file(py_file, repo_root)
                parsed_files.append(parsed)
            except Exception as exc:
                logger.warning("Skipping unparseable file %s: %s", py_file, exc)

        # 2. Index all symbols by symbol_id and by short name for resolution
        symbols_by_id: dict[str, CodeSymbol] = {}
        symbols_by_short_name: dict[str, list[CodeSymbol]] = {}

        for pf in parsed_files:
            for sym in pf.symbols:
                symbols_by_id[sym.symbol_id] = sym
                symbols_by_short_name.setdefault(sym.name, []).append(sym)
                graph.add_node(sym.symbol_id, symbol=sym)

        # 3. Add CONTAINS edges (Class -> Method)
        for sym in symbols_by_id.values():
            if sym.kind == "method" and "." in sym.qualified_name:
                parent_class_qname = sym.qualified_name.rsplit(".", 1)[0]
                parent_id = f"{sym.file_path}::{parent_class_qname}"
                if parent_id in symbols_by_id:
                    graph.add_edge(parent_id, sym.symbol_id, relation="CONTAINS", confidence=1.0)

        # 4. Resolve CALLS edges with confidence scoring
        for pf in parsed_files:
            file_symbols = {s.name: s for s in pf.symbols}
            for call in pf.calls:
                targets = self._resolve_call(
                    call=call,
                    parsed_file=pf,
                    file_symbols=file_symbols,
                    symbols_by_short_name=symbols_by_short_name,
                )
                for target_sym, confidence in targets:
                    if target_sym.symbol_id == call.caller_symbol_id:
                        continue  # Skip direct self-recursion edges
                    # Keep highest confidence if called multiple times inside the same function
                    existing = graph.get_edge_data(call.caller_symbol_id, target_sym.symbol_id)
                    if not existing or confidence > existing.get("confidence", 0.0):
                        graph.add_edge(
                            call.caller_symbol_id,
                            target_sym.symbol_id,
                            relation="CALLS",
                            confidence=confidence,
                            line_number=call.line_number,
                        )

        logger.info(
            "Built AST dependency graph: %d nodes, %d edges",
            graph.number_of_nodes(),
            graph.number_of_edges(),
        )
        return graph

    def _resolve_call(
        self,
        call: CallReference,
        parsed_file: ParsedFile,
        file_symbols: dict[str, CodeSymbol],
        symbols_by_short_name: dict[str, list[CodeSymbol]],
    ) -> list[tuple[CodeSymbol, float]]:
        """
        Resolves a CallReference to candidate CodeSymbols with a confidence score:
          - 1.0: Same-file function or explicitly imported symbol
          - 0.8: `self.method()` resolved inside the same class
          - 0.5: Method call on an untyped variable (`obj.method()`) matched by name
        """
        # Case A: `self.method()` inside a class
        if call.receiver_name == "self":
            caller_qname = call.caller_symbol_id.split("::", 1)[1]
            if "." in caller_qname:
                class_prefix = caller_qname.rsplit(".", 1)[0]
                expected_qname = f"{class_prefix}.{call.callee_name}"
                for sym in parsed_file.symbols:
                    if sym.qualified_name == expected_qname:
                        return [(sym, 0.85)]
            return []

        # Case B: Direct call `foo()` defined in the exact same file
        if call.receiver_name is None and call.callee_name in file_symbols:
            return [(file_symbols[call.callee_name], 1.0)]

        # Case C: Direct call `foo()` explicitly imported from another module
        if call.receiver_name is None and call.callee_name in parsed_file.imports:
            imported_path = parsed_file.imports[call.callee_name]  # e.g. "app.services.git_service.prepare_pr_workspace"
            expected_module_suffix = imported_path.rsplit(".", 1)[0].replace(".", "/") + ".py"
            candidates = symbols_by_short_name.get(call.callee_name, [])
            exact_matches = [s for s in candidates if s.file_path.endswith(expected_module_suffix)]
            if exact_matches:
                return [(s, 1.0) for s in exact_matches]

        # Case D: Untyped attribute call `service.execute()` -> ambiguous static resolution
        if call.receiver_name is not None:
            candidates = symbols_by_short_name.get(call.callee_name, [])
            method_candidates = [s for s in candidates if s.kind == "method"]
            if len(method_candidates) == 1:
                return [(method_candidates[0], 0.6)]
            if 1 < len(method_candidates) <= 3:
                return [(s, 0.4) for s in method_candidates]

        return []