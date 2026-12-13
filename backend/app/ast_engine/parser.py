import logging
from pathlib import Path

import tree_sitter_python as tspython
from tree_sitter import Language, Node, Parser

from app.ast_engine.models import CallReference, CodeSymbol, ParsedFile

logger = logging.getLogger(__name__)

PY_LANGUAGE = Language(tspython.language())


def _node_text(node: Node, source_bytes: bytes) -> str:
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


class PythonAstParser:
    """
    Parses Python files using Tree-sitter to extract classes, functions, methods,
    imports, and intra-function call references.
    """

    def __init__(self) -> None:
        self.parser = Parser(PY_LANGUAGE)

    def parse_file(self, file_path: Path, repo_root: Path) -> ParsedFile:
        rel_path = file_path.relative_to(repo_root).as_posix()
        source_bytes = file_path.read_bytes()
        tree = self.parser.parse(source_bytes)

        parsed = ParsedFile(file_path=rel_path)
        self._walk(
            node=tree.root_node,
            source_bytes=source_bytes,
            rel_path=rel_path,
            parsed=parsed,
            current_class=None,
            current_function_id=None,
        )
        return parsed

    def _walk(
        self,
        node: Node,
        source_bytes: bytes,
        rel_path: str,
        parsed: ParsedFile,
        current_class: str | None,
        current_function_id: str | None,
    ) -> None:
        # 1. Handle Import Statements: `import os` or `import numpy as np`
        if node.type == "import_statement":
            for child in node.children:
                if child.type == "dotted_name":
                    name = _node_text(child, source_bytes)
                    parsed.imports[name.split(".")[0]] = name
                elif child.type == "aliased_import":
                    name_node = child.child_by_field_name("name")
                    alias_node = child.child_by_field_name("alias")
                    if name_node and alias_node:
                        parsed.imports[_node_text(alias_node, source_bytes)] = _node_text(name_node, source_bytes)

        # 2. Handle From-Imports: `from app.utils import hash_token as ht`
        elif node.type == "import_from_statement":
            module_node = node.child_by_field_name("module_name")
            module_name = _node_text(module_node, source_bytes) if module_node else ""
            for child in node.children:
                if child.type == "dotted_name" and child != module_node:
                    sym = _node_text(child, source_bytes)
                    parsed.imports[sym] = f"{module_name}.{sym}" if module_name else sym
                elif child.type == "aliased_import":
                    name_node = child.child_by_field_name("name")
                    alias_node = child.child_by_field_name("alias")
                    if name_node and alias_node:
                        sym = _node_text(name_node, source_bytes)
                        alias = _node_text(alias_node, source_bytes)
                        parsed.imports[alias] = f"{module_name}.{sym}" if module_name else sym

        # 3. Handle Class Definitions
        elif node.type == "class_definition":
            name_node = node.child_by_field_name("name")
            if name_node:
                class_name = _node_text(name_node, source_bytes)
                qualified = f"{current_class}.{class_name}" if current_class else class_name
                symbol_id = f"{rel_path}::{qualified}"
                parsed.symbols.append(
                    CodeSymbol(
                        symbol_id=symbol_id,
                        name=class_name,
                        qualified_name=qualified,
                        kind="class",
                        file_path=rel_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        source_code=_node_text(node, source_bytes),
                    )
                )
                for child in node.children:
                    self._walk(child, source_bytes, rel_path, parsed, qualified, current_function_id)
                return

        # 4. Handle Function & Method Definitions
        elif node.type == "function_definition":
            name_node = node.child_by_field_name("name")
            if name_node:
                func_name = _node_text(name_node, source_bytes)
                qualified = f"{current_class}.{func_name}" if current_class else func_name
                kind = "method" if current_class else "function"
                symbol_id = f"{rel_path}::{qualified}"
                parsed.symbols.append(
                    CodeSymbol(
                        symbol_id=symbol_id,
                        name=func_name,
                        qualified_name=qualified,
                        kind=kind,
                        file_path=rel_path,
                        start_line=node.start_point[0] + 1,
                        end_line=node.end_point[0] + 1,
                        source_code=_node_text(node, source_bytes),
                    )
                )
                for child in node.children:
                    self._walk(child, source_bytes, rel_path, parsed, current_class, symbol_id)
                return

        # 5. Handle Function / Method Calls inside an active function
        elif node.type == "call" and current_function_id is not None:
            func_node = node.child_by_field_name("function")
            if func_node:
                callee_name, receiver_name = self._extract_call_target(func_node, source_bytes)
                if callee_name:
                    parsed.calls.append(
                        CallReference(
                            caller_symbol_id=current_function_id,
                            callee_name=callee_name,
                            receiver_name=receiver_name,
                            line_number=node.start_point[0] + 1,
                        )
                    )

        for child in node.children:
            self._walk(child, source_bytes, rel_path, parsed, current_class, current_function_id)

    def _extract_call_target(self, func_node: Node, source_bytes: bytes) -> tuple[str | None, str | None]:
        """
        Extracts (callee_name, receiver_name) from a call's function expression.
        Examples:
          foo()        -> ("foo", None)
          self.save()  -> ("save", "self")
          db.query()   -> ("query", "db")
        """
        if func_node.type == "identifier":
            return _node_text(func_node, source_bytes), None

        if func_node.type == "attribute":
            attr_node = func_node.child_by_field_name("attribute")
            obj_node = func_node.child_by_field_name("object")
            callee = _node_text(attr_node, source_bytes) if attr_node else None
            receiver = _node_text(obj_node, source_bytes) if obj_node else None
            return callee, receiver

        return None, None