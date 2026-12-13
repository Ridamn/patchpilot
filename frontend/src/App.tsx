import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  GitPullRequest,
  Loader2,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { DependencyGraphView } from "./components/DependencyGraphView";
import { DiffViewer } from "./components/DiffViewer";
import { LiveExecutionCard } from "./components/LiveExecutionCard";
import { SandDuneBackdrop } from "./components/SandDuneBackdrop";
import { SandboxPatchCard } from "./components/SandboxPatchCard";
import { PipelinePill, VerificationPill } from "./components/StatusPill";
import { TopNavbar, type NavSection, type ViewMode } from "./components/TopNavbar";
import { useJobStream } from "./hooks/useJobStream";
import type { ReviewJobDetail, ReviewJobSummary } from "./types/job";

const API_BASE = "http://127.0.0.1:8000";

export default function App() {
  const [jobs, setJobs] = useState<ReviewJobSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<ReviewJobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [viewMode, setViewMode] = useState<ViewMode>("live");
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [highlightInspect, setHighlightInspect] = useState(false);

  const astSectionRef = useRef<HTMLDivElement>(null);
  const sandboxSectionRef = useRef<HTMLDivElement>(null);
  const diffSectionRef = useRef<HTMLDivElement>(null);
  const reviewsSectionRef = useRef<HTMLDivElement>(null);

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/jobs`);
      const data: ReviewJobSummary[] = await res.json();
      setJobs(data);
      setSelectedId((prev) => prev ?? (data.length > 0 ? data[0].id : null));
    } catch (err) {
      console.error("Failed to fetch jobs:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchJobDetail = useCallback(async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/jobs/${id}`);
      if (res.ok) {
        const data: ReviewJobDetail = await res.json();
        setSelectedJob(data);
      }
    } catch (err) {
      console.error("Failed to fetch job detail:", err);
    }
  }, []);

  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchJobs();
    if (selectedId) {
      await fetchJobDetail(selectedId);
    }
    setTimeout(() => setIsRefreshing(false), 350);
  }, [fetchJobs, fetchJobDetail, selectedId]);

  const { events } = useJobStream(selectedId, () => {
    fetchJobs();
    if (selectedId) fetchJobDetail(selectedId);
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (active) {
        await fetchJobs();
      }
    };
    void load();
    if (viewMode !== "live") {
      return () => {
        active = false;
      };
    }
    const interval = setInterval(() => {
      void fetchJobs();
    }, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [fetchJobs, viewMode]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const loadDetail = async () => {
      if (active) {
        await fetchJobDetail(selectedId);
      }
    };
    void loadDetail();
    return () => {
      active = false;
    };
  }, [selectedId, fetchJobDetail]);

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section);
    if (section === "dashboard") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (section === "reviews") {
      setSelectorOpen(true);
      reviewsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (section === "ast") {
      astSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (section === "sandbox") {
      sandboxSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const handleInspectAstAndDiff = () => {
    setHighlightInspect(true);
    astSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => setHighlightInspect(false), 1600);
  };

  const visibleJobs =
    viewMode === "history"
      ? jobs.filter((j) => j.status === "COMPLETED" || j.status === "FAILED")
      : jobs;

  const activeSummary = jobs.find((j) => j.id === selectedId) ?? selectedJob;
  const bugs = selectedJob?.findings_json ?? [];
  const bugCount = bugs.length;
  const graphNodes = selectedJob?.graph_stats_json?.total_nodes ?? 0;
  const callEdges = selectedJob?.graph_stats_json?.total_edges ?? 0;
  const modifiedSymbols = selectedJob?.graph_stats_json?.changed_symbols.length ?? 0;

  return (
    <div className="sand-dune-canvas min-h-screen text-[#141413]">
      <SandDuneBackdrop />

      <div className="relative z-10 flex min-h-screen flex-col">
        <TopNavbar
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          onRefresh={handleManualRefresh}
          isRefreshing={isRefreshing}
          totalJobs={jobs.length}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-12 sm:px-6 lg:px-8">
          {loading ? (
            <div className="card-warm mx-auto mt-10 flex max-w-md items-center justify-center gap-3 rounded-[24px] p-8 text-sm font-medium text-[#6E6A63]">
              <Loader2 className="h-5 w-5 animate-spin text-[#141413]" />
              Loading PatchPilot workspace...
            </div>
          ) : jobs.length === 0 ? (
            /* Empty State (0 PRs) */
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[26fr_44fr_30fr]">
              <div className="space-y-6">
                <div className="card-selector rounded-[20px] p-5">
                  <div className="text-[13px] font-bold text-[#141413]">
                    No Pull Requests Yet
                  </div>
                  <p className="mt-1 text-[12px] text-[#6E6A63]">
                    Trigger a GitHub webhook (<span className="font-mono">opened</span> or{" "}
                    <span className="font-mono">synchronize</span>) to watch PatchPilot run live.
                  </p>
                </div>

                <div className="px-1 pt-2">
                  <div className="text-[68px] font-bold leading-none tracking-[-0.04em] text-[#141413]">
                    0
                  </div>
                  <h2 className="mt-2 text-[20px] font-bold tracking-[-0.02em] text-[#141413]">
                    Identified Bugs
                  </h2>
                  <p className="mt-1.5 text-[13px] text-[#6E6A63]">
                    Waiting for incoming PR webhooks.
                  </p>
                </div>
              </div>

              <div className="card-elevated flex flex-col items-center justify-center rounded-[26px] p-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F0E8] text-[#141413]">
                  <GitPullRequest className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-[18px] font-bold text-[#141413]">
                  Ready for Autonomous PR Review
                </h2>
                <p className="mt-2 max-w-md text-[14px] leading-relaxed text-[#6E6A63]">
                  Once a Pull Request is queued, PatchPilot slices its AST dependency graph,
                  audits logic &amp; security boundaries, and verifies fixes inside an isolated
                  Docker sandbox.
                </p>
              </div>

              <div className="space-y-6">
                <LiveExecutionCard status="QUEUED" events={[]} />
                <SandboxPatchCard
                  proposedPatch={null}
                  testLogs={null}
                  verificationStatus={null}
                />
              </div>
            </div>
          ) : (
            /* Asymmetrical 3-Column Spatial Bento Layout (26% / 44% / 30%) */
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[26fr_44fr_30fr]">
              {/* ============================================================
                  LEFT COLUMN (26%): Anchor & Key Metrics
                 ============================================================ */}
              <div ref={reviewsSectionRef} className="space-y-7">
                {/* 1. Active PR Selector Card */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSelectorOpen((o) => !o)}
                    className="card-selector w-full rounded-[20px] p-4.5 text-left transition hover:border-[#B8A589]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[14px] font-bold tracking-[-0.01em] text-[#141413]">
                        {activeSummary
                          ? `${activeSummary.repo_full_name} #${activeSummary.pr_number}`
                          : "Select Pull Request"}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {activeSummary && (
                          <span className="rounded-md bg-[#EFEAE1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6E6A63]">
                            #{activeSummary.pr_number}
                          </span>
                        )}
                        <ChevronDown
                          className={`h-3.5 w-3.5 text-[#6E6A63] transition-transform ${
                            selectorOpen ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </div>

                    {activeSummary && (
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="font-mono text-[12px] font-medium text-[#6E6A63]">
                          #{activeSummary.head_sha.slice(0, 7)}
                        </span>
                        <VerificationPill status={activeSummary.verification_status} />
                      </div>
                    )}
                  </button>

                  {/* PR Switcher Popover */}
                  {selectorOpen && (
                    <div className="card-elevated absolute right-0 left-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-[18px] p-2 code-scroll">
                      <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6A63]">
                        Pull Request Reviews ({visibleJobs.length})
                      </div>
                      {visibleJobs.length === 0 ? (
                        <div className="px-3 py-3 text-xs text-[#6E6A63]">
                          No {viewMode === "history" ? "completed" : ""} jobs found.
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {visibleJobs.map((job) => {
                            const isSelected = job.id === selectedId;
                            return (
                              <button
                                key={job.id}
                                type="button"
                                onClick={() => {
                                  setSelectedId(job.id);
                                  setSelectorOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                                  isSelected
                                    ? "bg-[#F5F0E8] font-semibold"
                                    : "hover:bg-[#FAF8F4]"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="truncate text-[12.5px] font-semibold text-[#141413]">
                                    {job.repo_full_name} #{job.pr_number}
                                  </div>
                                  <div className="font-mono text-[11px] text-[#6E6A63]">
                                    {job.head_sha.slice(0, 7)} &bull; {job.status}
                                  </div>
                                </div>
                                <VerificationPill status={job.verification_status} />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Hero Bug Counter (Open Canvas Typography — No Box) */}
                <div className="px-2 pt-1 pb-2">
                  <div
                    className={`text-[68px] font-bold leading-none tracking-[-0.04em] ${
                      bugCount > 0 ? "text-[#B91C1C]" : "text-[#141413]"
                    }`}
                  >
                    {bugCount}
                  </div>
                  <h2 className="mt-2.5 text-[20px] font-bold tracking-[-0.02em] text-[#141413]">
                    Identified Bugs
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#6E6A63]">
                    {bugCount === 0
                      ? "No concrete bugs reported for this PR."
                      : `${bugCount} concrete defect${bugCount === 1 ? "" : "s"} localized in this PR.`}
                  </p>
                  <p className="mt-0.5 text-[12.5px] font-medium text-[#6E6A63]">
                    {bugCount === 0
                      ? "All clear \u2022 100% verified"
                      : selectedJob?.verification_status === "VERIFIED"
                      ? "Sandbox patch verified \u2022 Ready for review"
                      : `Verification: ${selectedJob?.verification_status ?? "PENDING"}`}
                  </p>
                </div>

                {/* 3. AST Dependency Slice Card (Warm Gold Accent Card) */}
                <div className="relative pb-3">
                  <div className="card-gold rounded-[24px] p-5 text-[#18181B]">
                    <h3 className="text-[14.5px] font-bold tracking-[-0.01em] text-[#18181B]">
                      AST Dependency Slice
                    </h3>

                    <div className="mt-4 grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-[28px] font-bold leading-none tracking-[-0.03em]">
                          {graphNodes}
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium leading-tight text-[#18181B]/75">
                          Graph Nodes
                        </div>
                      </div>
                      <div>
                        <div className="text-[28px] font-bold leading-none tracking-[-0.03em]">
                          {callEdges}
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium leading-tight text-[#18181B]/75">
                          Call/Contain Edges
                        </div>
                      </div>
                      <div>
                        <div className="text-[28px] font-bold leading-none tracking-[-0.03em]">
                          {modifiedSymbols}
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium leading-tight text-[#18181B]/75">
                          Modified Symbols
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Floating circular white action badge overlapping bottom-right */}
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    title="Refresh AST slice"
                    className="absolute right-4 bottom-0 flex h-10 w-10 items-center justify-center rounded-full border border-[#1C1917]/[0.08] bg-white text-[#141413] shadow-[0_8px_20px_rgba(45,35,20,0.14)] transition hover:scale-105 active:scale-95"
                  >
                    <RotateCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              {/* ============================================================
                  CENTER COLUMN (44%): Primary Focal Piece
                 ============================================================ */}
              <div className="space-y-6">
                {!selectedJob ? (
                  <div className="card-warm rounded-[24px] p-8 text-center text-sm text-[#6E6A63]">
                    Select a Pull Request to inspect its analysis, AST dependency flow, and
                    sandbox verification.
                  </div>
                ) : (
                  <>
                    {/* 1. PR Header & Pipeline Card */}
                    <div className="card-warm rounded-[24px] p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <GitPullRequest className="h-5 w-5 shrink-0 text-[#141413]" />
                            <h2 className="truncate text-[20px] font-bold tracking-[-0.02em] text-[#141413]">
                              {selectedJob.repo_full_name} #{selectedJob.pr_number}
                            </h2>
                          </div>
                          <p className="mt-1.5 font-mono text-[12px] text-[#6E6A63]">
                            Job: {selectedJob.id} &bull; Base: {selectedJob.base_sha.slice(0, 7)}{" "}
                            &rarr; Head: {selectedJob.head_sha.slice(0, 7)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center gap-2">
                        <PipelinePill status={selectedJob.status} prefix="Pipeline" />
                        <VerificationPill status={selectedJob.verification_status} />
                      </div>

                      {selectedJob.error_message && (
                        <div className="mt-3.5 rounded-xl border border-rose-200 bg-[#FEE2E2]/70 px-3.5 py-2.5 text-[12.5px] font-medium text-[#B91C1C]">
                          {selectedJob.error_message}
                        </div>
                      )}
                    </div>

                    {/* 2. PR Review Analysis Card (Elevated Centerpiece) */}
                    <div className="card-elevated rounded-[26px] p-6 sm:p-7">
                      <h3 className="text-[19px] font-bold tracking-[-0.02em] text-[#141413]">
                        PR Review Analysis
                      </h3>

                      <p className="mt-3 text-[15px] leading-[1.6] text-[#2C2A27]">
                        {selectedJob.review_summary ||
                          (selectedJob.status === "COMPLETED"
                            ? "Analysis completed for this pull request."
                            : "PatchPilot is currently analyzing the diff and AST dependency slice...")}
                      </p>

                      {/* Itemized Bug Cards when bugs > 0 */}
                      {bugCount > 0 && (
                        <div className="mt-4 space-y-2.5">
                          {bugs.map((f, idx) => (
                            <div
                              key={idx}
                              className="rounded-2xl border border-[#FEE2E2] bg-[#FFF8F8] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[13.5px] font-bold text-[#B91C1C]">
                                  {f.title}
                                </span>
                                <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-[#B91C1C]">
                                  {f.severity} &bull; {f.file_path}:{f.line_number}
                                </span>
                              </div>
                              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#3F3C37]">
                                {f.root_cause}
                              </p>
                              <p className="mt-1 text-[12px] text-[#6E6A63]">
                                <strong className="font-semibold text-[#141413]">Evidence:</strong>{" "}
                                {f.evidence}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="mt-5">
                        <button
                          type="button"
                          onClick={handleInspectAstAndDiff}
                          className="inline-flex items-center gap-2 rounded-full bg-[#141413] px-5 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#2A2927] active:scale-[0.98]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Inspect AST &amp; Diff
                        </button>
                      </div>
                    </div>

                    {/* 3. AST Dependency Flow Card */}
                    <div ref={astSectionRef}>
                      <DependencyGraphView
                        stats={selectedJob.graph_stats_json}
                        highlighted={highlightInspect}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* ============================================================
                  RIGHT COLUMN (30%): Live Execution & Developer Workspace
                 ============================================================ */}
              <div className="space-y-6">
                {/* 1. Live Execution Stream (SSE) Card */}
                <LiveExecutionCard
                  status={selectedJob?.status ?? "QUEUED"}
                  events={events}
                />

                {/* 2. Sandbox-Verified Patch Card */}
                <div ref={sandboxSectionRef}>
                  <SandboxPatchCard
                    proposedPatch={selectedJob?.proposed_patch ?? null}
                    testLogs={selectedJob?.test_logs ?? null}
                    verificationStatus={selectedJob?.verification_status ?? null}
                  />
                </div>

                {/* 3. Original PR Diff Card (Dark Developer Workspace) */}
                <div ref={diffSectionRef}>
                  <DiffViewer
                    title="Original PR Diff"
                    diff={selectedJob?.diff_text ?? null}
                    emptyText="No diff captured."
                    highlighted={highlightInspect}
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
