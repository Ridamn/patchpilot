import { AlertTriangle, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import type { JobStatus, VerificationStatus } from "../types/job";

export function VerificationPill({ status }: { status: VerificationStatus }) {
  if (!status || status === "PENDING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EFE8] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#6E6A63]">
        <Clock className="h-3 w-3" />
        PENDING
      </span>
    );
  }

  if (status === "VERIFIED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#15803D]">
        <CheckCircle2 className="h-3 w-3" />
        VERIFIED
      </span>
    );
  }

  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#B91C1C]">
        <XCircle className="h-3 w-3" />
        REJECTED
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#B45309]">
      <AlertTriangle className="h-3 w-3" />
      INCONCLUSIVE
    </span>
  );
}

export function PipelinePill({
  status,
  prefix,
}: {
  status: JobStatus | string;
  prefix?: string;
}) {
  const normalized = status.toUpperCase();

  if (normalized === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#15803D]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
        {prefix ? `${prefix}: COMPLETED` : "COMPLETED"}
      </span>
    );
  }

  if (normalized === "FAILED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#B91C1C]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]" />
        {prefix ? `${prefix}: FAILED` : "FAILED"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#B45309]">
      <Loader2 className="h-3 w-3 animate-spin" />
      {prefix ? `${prefix}: ${normalized}` : normalized}
    </span>
  );
}
