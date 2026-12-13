import { Check } from "lucide-react";
import type { JobStatus, StreamEvent } from "../types/job";
import { PipelinePill } from "./StatusPill";

interface LiveExecutionCardProps {
  status: JobStatus;
  events: StreamEvent[];
}

interface StepInfo {
  label: string;
  done: boolean;
  active: boolean;
}

function deriveSteps(status: JobStatus): StepInfo[] {
  const order: Record<JobStatus, number> = {
    QUEUED: 0,
    CLONING: 0,
    ANALYZING: 1,
    VERIFYING: 2,
    COMPLETED: 3,
    FAILED: 2,
  };
  const rank = order[status] ?? 0;

  return [
    {
      label: "Webhook Triggered",
      done: rank >= 1 || status === "COMPLETED",
      active: status === "QUEUED" || status === "CLONING",
    },
    {
      label: "AST Slice Parsed",
      done: rank >= 2 || status === "COMPLETED",
      active: status === "ANALYZING",
    },
    {
      label: "Sandbox Verified",
      done: status === "COMPLETED",
      active: status === "VERIFYING",
    },
  ];
}

export function LiveExecutionCard({ status, events }: LiveExecutionCardProps) {
  const steps = deriveSteps(status);
  const latestEvent = events[events.length - 1];

  return (
    <div className="card-warm rounded-[22px] p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[14.5px] font-bold tracking-[-0.01em] text-[#141413]">
            Live Execution Stream (SSE)
          </h3>
          <p className="mt-0.5 text-[12px] text-[#6E6A63]">
            Real-time pipeline execution flow
          </p>
        </div>
        <PipelinePill status={status} />
      </div>

      {/* Horizontal 3-Step Connected Stepper */}
      <div className="relative mt-5 mb-4">
        {/* Track Line */}
        <div
          className="absolute top-[9px] right-[16%] left-[16%] h-[1.5px] bg-[#E5DFD5]"
          aria-hidden="true"
        />

        <div className="relative grid grid-cols-3 gap-2">
          {steps.map((step) => (
            <div key={step.label} className="flex flex-col items-center text-center">
              <div
                className={`relative z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full border transition-all ${
                  step.done
                    ? "border-[#15803D]/30 bg-[#DCFCE7] text-[#15803D]"
                    : step.active
                    ? "border-[#B45309]/40 bg-[#FEF3C7] text-[#B45309] ring-4 ring-[#FEF3C7]/60"
                    : "border-[#D6CFC3] bg-[#F5F0E8] text-[#9A9389]"
                }`}
              >
                {step.done ? (
                  <Check className="h-2.5 w-2.5 stroke-[2.75]" />
                ) : (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      step.active ? "animate-pulse bg-[#B45309]" : "bg-[#B8AFA2]"
                    }`}
                  />
                )}
              </div>
              <span className="mt-2 text-[11px] font-semibold leading-tight text-[#141413]">
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Status */}
      <div className="flex items-center justify-between border-t border-[#1C1917]/[0.05] pt-3 text-[12px]">
        <span className="text-[#6E6A63]">
          Current status:{" "}
          <strong
            className={
              status === "COMPLETED"
                ? "font-semibold text-[#15803D]"
                : status === "FAILED"
                ? "font-semibold text-[#B91C1C]"
                : "font-semibold text-[#B45309]"
            }
          >
            {status}
          </strong>
        </span>
        {latestEvent && (
          <span className="max-w-[165px] truncate font-mono text-[10.5px] text-[#6E6A63]" title={latestEvent.message}>
            {latestEvent.message}
          </span>
        )}
      </div>
    </div>
  );
}
