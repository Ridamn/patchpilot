import { Terminal } from "lucide-react";

interface SandboxPatchCardProps {
  proposedPatch: string | null;
  testLogs: string | null;
  verificationStatus: string | null;
}

const WAVEFORM_HEIGHTS = [10, 18, 28, 16, 34, 22, 14, 26, 12];

export function SandboxPatchCard({
  proposedPatch,
  testLogs,
  verificationStatus,
}: SandboxPatchCardProps) {
  const hasPatchOrLogs = Boolean(proposedPatch || testLogs);

  return (
    <div className="card-frosted rounded-[22px] p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[14.5px] font-bold tracking-[-0.01em] text-[#141413]">
            Sandbox-Verified Patch
          </h3>
          <p className="mt-0.5 text-[12px] text-[#6E6A63]">
            Isolated Docker Sandbox Test Output
          </p>
        </div>
        {hasPatchOrLogs && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EFEAE1] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#141413]">
            <Terminal className="h-3 w-3 text-[#15803D]" />
            pytest
          </span>
        )}
      </div>

      {!hasPatchOrLogs ? (
        <div className="mt-4 flex flex-col items-center justify-center py-3 text-center">
          {/* Minimalist Activity Waveform */}
          <div className="flex h-10 items-center justify-center gap-1.5" aria-hidden="true">
            {WAVEFORM_HEIGHTS.map((height, idx) => (
              <span
                key={idx}
                className="w-[2.5px] rounded-full bg-[#CFC7BA]"
                style={{ height: `${height}px` }}
              />
            ))}
          </div>
          <p className="mt-3 text-[12px] font-medium text-[#6E6A63]">
            No verified patch generated
          </p>
        </div>
      ) : (
        <div className="mt-3.5 space-y-2.5">
          {proposedPatch && (
            <pre className="code-scroll max-h-36 overflow-auto rounded-xl bg-[#232325] p-3 font-mono text-[11.5px] leading-relaxed text-emerald-300">
              {proposedPatch}
            </pre>
          )}
          {testLogs && (
            <pre className="code-scroll max-h-32 overflow-auto rounded-xl border border-[#1C1917]/[0.07] bg-[#F6F2EA] p-3 font-mono text-[11px] leading-relaxed text-[#141413]">
              {testLogs}
            </pre>
          )}
          <div className="flex items-center justify-between text-[11.5px] text-[#6E6A63]">
            <span>Sandbox verdict</span>
            <span className="font-mono font-semibold text-[#141413]">
              {verificationStatus ?? "RECORDED"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
