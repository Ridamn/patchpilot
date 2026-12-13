from dataclasses import dataclass, field
from typing import Literal

SymbolKind = Literal["function", "method", "class"]


@dataclass(frozen=True)
class CodeSymbol:
    """
    Represents a class, standalone function, or class method extracted from source code.
    """
    symbol_id: str          # e.g. "app/services/auth.py::AuthService.login"
    name: str               # e.g. "login"
    qualified_name: str     # e.g. "AuthService.login"
    kind: SymbolKind
    file_path: str          # Relative POSIX path from repo root
    start_line: int         # 1-indexed inclusive
    end_line: int           # 1-indexed inclusive
    source_code: str


@dataclass(frozen=True)
class CallReference:
    """
    Represents a function or method invocation found inside a caller symbol.
    """
    caller_symbol_id: str
    callee_name: str        # Raw name called, e.g. "validate_token" or "save"
    receiver_name: str | None  # e.g. "self" or "db" in db.save(), None for direct calls
    line_number: int


@dataclass
class ParsedFile:
    """
    All structural information extracted from a single source file.
    """
    file_path: str
    symbols: list[CodeSymbol] = field(default_factory=list)
    calls: list[CallReference] = field(default_factory=list)
    imports: dict[str, str] = field(default_factory=dict)  # local_alias -> module_or_symbol_path