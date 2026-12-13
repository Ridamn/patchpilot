import { ArrowRight, FileCode2, FlaskConical, GitCommit } from "lucide-react";
import type { GraphStats } from "../types/job";

interface Props {
  stats: GraphStats | null;
}

function SymbolPill({ id, variant }: { id: string; variant: "caller" | "changed" | "callee" | "test" }) {
  const [file, symbol] = id.split("::");
  const styles = {
    caller: "border-amber-500/40 bg-amber-950/30 text-amber-200",
    changed: "border-sky-500/60 bg-sky-950/40 text-sky-200 ring-1 ring-sky-500/30",
    callee: "border-purple-500/40 bg-purple-950/30 text-purple-200",
    test: "border-emerald-500/40 bg-emerald-950/30 text-emerald-200",
  }[variant];

  return (
    <div className={`rounded-lg border px-3 py-2 text-xs ${styles}`}>
      <div className="font-mono font-semibold">{symbol || id}</div>
      {file && <div className="mt-0.5 truncate text-[11px] opacity-70">{file}</div>}
    </div>
  );
}

export function DependencyGraphView({ stats }: Props) {
  if (!stats) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-sm text-slate-400">
        AST dependency slice not available yet.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitCommit className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-100">AST Dependency Slice</h3>
        </div>
        <div className="flex gap-3 text-xs text-slate-400">
          <span>Graph Nodes: <strong className="text-slate-200">{stats.total_nodes}</strong></span>
          <span>Call/Contain Edges: <strong className="text-slate-200">{stats.total_edges}</strong></span>
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Upstream Callers */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            Upstream Callers ({stats.callers.length})
          </div>
          {stats.callers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-500">
              No direct upstream callers
            </div>
          ) : (
            stats.callers.map((id) => <SymbolPill key={id} id={id} variant="caller" />)
          )}
        </div>

        <div className="hidden justify-center lg:flex">
          <ArrowRight className="h-4 w-4 text-slate-600" />
        </div>

        {/* Modified Symbols */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            <FileCode2 className="h-3.5 w-3.5" />
            Modified Symbols ({stats.changed_symbols.length})
          </div>
          {stats.changed_symbols.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-500">
              No Python symbols intersected diff
            </div>
          ) : (
            stats.changed_symbols.map((id) => <SymbolPill key={id} id={id} variant="changed" />)
          )}
        </div>

        <div className="hidden justify-center lg:flex">
          <ArrowRight className="h-4 w-4 text-slate-600" />
        </div>

        {/* Downstream Callees */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
            Downstream Callees ({stats.callees.length})
          </div>
          {stats.callees.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-500">
              No direct internal callees
            </div>
          ) : (
            stats.callees.map((id) => <SymbolPill key={id} id={id} variant="callee" />)
          )}
        </div>
      </div>

      {/* Related Test Coverage */}
      {stats.related_tests.length > 0 && (
        <div className="mt-4 border-t border-slate-800 pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            <FlaskConical className="h-3.5 w-3.5" />
            Impacted Test Functions ({stats.related_tests.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.related_tests.map((id) => (
              <SymbolPill key={id} id={id} variant="test" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}