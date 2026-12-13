import { ArrowRight, FlaskConical, GitCommit, GitFork, Share2 } from "lucide-react";
import type { GraphStats } from "../types/job";

interface Props {
  stats: GraphStats | null;
  highlighted?: boolean;
}

function SymbolTag({ id, accent }: { id: string; accent: "caller" | "changed" | "callee" | "test" }) {
  const [file, symbol] = id.split("::");
  const styles = {
    caller: "border-[#E7DBC9] bg-white text-[#141413]",
    changed: "border-[#FAD673] bg-[#FEF9E7] text-[#141413]",
    callee: "border-[#E7DBC9] bg-white text-[#141413]",
    test: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  }[accent];

  return (
    <div className={`rounded-lg border px-2.5 py-1.5 text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${styles}`}>
      <div className="truncate font-mono font-semibold">{symbol || id}</div>
      {file && <div className="truncate text-[10px] text-[#6E6A63]">{file}</div>}
    </div>
  );
}

export function DependencyGraphView({ stats, highlighted = false }: Props) {
  const callersCount = stats?.callers.length ?? 0;
  const changedCount = stats?.changed_symbols.length ?? 0;
  const calleesCount = stats?.callees.length ?? 0;
  const testsCount = stats?.related_tests.length ?? 0;

  return (
    <div
      className={`card-warm rounded-[24px] p-5 sm:p-6 transition-all duration-300 ${
        highlighted ? "ring-2 ring-[#141413]/20" : ""
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] font-bold tracking-[-0.01em] text-[#141413]">
          AST Dependency Flow
        </h3>
        {stats && (
          <span className="font-mono text-[11px] font-medium text-[#6E6A63]">
            {stats.total_nodes} nodes &bull; {stats.total_edges} edges
          </span>
        )}
      </div>

      {/* Horizontal 3-node connected diagram */}
      <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Node 1: Upstream Callers */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#1C1917]/[0.06] bg-[#FAF8F4] p-3.5">
          <div>
            <div className="mb-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAE1] text-[#6E6A63]">
              <ArrowRight className="h-3.5 w-3.5" />
            </div>
            <div className="text-[12.5px] font-bold text-[#141413]">
              Upstream Callers ({callersCount})
            </div>
          </div>
          {callersCount === 0 ? (
            <p className="mt-1.5 text-[11.5px] leading-snug text-[#6E6A63]">
              No direct upstream callers
            </p>
          ) : (
            <div className="mt-2.5 max-h-28 space-y-1.5 overflow-y-auto code-scroll">
              {stats?.callers.map((id) => (
                <SymbolTag key={id} id={id} accent="caller" />
              ))}
            </div>
          )}
        </div>

        <div className="hidden items-center justify-center sm:flex">
          <ArrowRight className="h-4 w-4 text-[#B8AFA2]" />
        </div>

        {/* Node 2: Modified Symbols */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#1C1917]/[0.06] bg-[#FAF8F4] p-3.5">
          <div>
            <div className="mb-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAE1] text-[#6E6A63]">
              <GitFork className="h-3.5 w-3.5" />
            </div>
            <div className="text-[12.5px] font-bold text-[#141413]">
              Modified Symbols ({changedCount})
            </div>
          </div>
          {changedCount === 0 ? (
            <p className="mt-1.5 text-[11.5px] leading-snug text-[#6E6A63]">
              No Python symbols intersected diff
            </p>
          ) : (
            <div className="mt-2.5 max-h-28 space-y-1.5 overflow-y-auto code-scroll">
              {stats?.changed_symbols.map((id) => (
                <SymbolTag key={id} id={id} accent="changed" />
              ))}
            </div>
          )}
        </div>

        <div className="hidden items-center justify-center sm:flex">
          <ArrowRight className="h-4 w-4 text-[#B8AFA2]" />
        </div>

        {/* Node 3: Downstream Callees */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#1C1917]/[0.06] bg-[#FAF8F4] p-3.5">
          <div>
            <div className="mb-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAE1] text-[#6E6A63]">
              <Share2 className="h-3.5 w-3.5" />
            </div>
            <div className="text-[12.5px] font-bold text-[#141413]">
              Downstream Callees ({calleesCount})
            </div>
          </div>
          {calleesCount === 0 ? (
            <p className="mt-1.5 text-[11.5px] leading-snug text-[#6E6A63]">
              No direct internal callees
            </p>
          ) : (
            <div className="mt-2.5 max-h-28 space-y-1.5 overflow-y-auto code-scroll">
              {stats?.callees.map((id) => (
                <SymbolTag key={id} id={id} accent="callee" />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Impacted Test Coverage */}
      {testsCount > 0 && stats && (
        <div className="mt-4 border-t border-[#1C1917]/[0.06] pt-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
            <FlaskConical className="h-3.5 w-3.5" />
            Impacted Test Functions ({testsCount})
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.related_tests.map((id) => (
              <SymbolTag key={id} id={id} accent="test" />
            ))}
          </div>
        </div>
      )}

      {!stats && (
        <div className="mt-3 flex items-center gap-1.5 text-[11.5px] text-[#6E6A63]">
          <GitCommit className="h-3.5 w-3.5" />
          AST dependency slice will populate once analysis finishes.
        </div>
      )}
    </div>
  );
}
