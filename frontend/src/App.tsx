import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitPullRequest,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";
import { DependencyGraphView } from "./components/DependencyGraphView";
import { DiffViewer } from "./components/DiffViewer";
import { useJobStream } from "./hooks/useJobStream";
import type { ReviewJobDetail, ReviewJobSummary, VerificationStatus } from "./types/job";

const API_BASE = "http://127.0.0.1:8000";

function VerificationBadge({ status }: { status: VerificationStatus }) {
  if (!status || status === "PENDING") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
        <Clock className="h-3 w-3" /> Pending
      </span>
    );
  }
  if (status === "VERIFIED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/30">
        <CheckCircle2 className="h-3.5 w-3.5" /> VERIFIED
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-400 ring-1 ring-rose-500/30">
        <XCircle className="h-3.5 w-3.5" /> REJECTED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300 ring-1 ring-amber-500/30">
      <AlertTriangle className="h-3.5 w-3.5" /> INCONCLUSIVE
    </span>
  );
}

export default function App() {
  const [jobs, setJobs] = useState<ReviewJobSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<ReviewJobDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchJobs = async () => {
    try {
      const res = await fetch(`${API_BASE}/jobs`);
      const data: ReviewJobSummary[] = await res.json();
      setJobs(data);
      if (!selectedId && data.length > 0) {
        setSelectedId(data[0].id);
      }
    } catch (err) {
      console.error("Failed to fetch jobs:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchJobDetail = async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/jobs/${id}`);
      if (res.ok) {
        const data: ReviewJobDetail = await res.json();
        setSelectedJob(data);
      }
    } catch (err) {
      console.error("Failed to fetch job detail:", err);
    }
  };

  const { events } = useJobStream(selectedId, () => {
    fetchJobs();
    if (selectedId) fetchJobDetail(selectedId);
  });

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedId) {
      fetchJobDetail(selectedId);
    }
  }, [selectedId]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">PatchPilot</h1>
              <p className="text-xs text-slate-400">
                AST-Aware Autonomous Codebase Debugger &amp; Verified PR Reviewer
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              fetchJobs();
              if (selectedId) fetchJobDetail(selectedId);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </header>

      {/* Main Split View */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-6 lg:grid-cols-[340px_1fr]">
        {/* Left Sidebar: Pull Request Queue */}
        <aside className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Pull Request Reviews ({jobs.length})
            </h2>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading review jobs...
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-5 text-xs text-slate-500">
              No PR reviews yet. Trigger a GitHub webhook to watch PatchPilot run live.
            </div>
          ) : (
            <div className="space-y-2.5">
              {jobs.map((job) => {
                const isSelected = job.id === selectedId;
                return (
                  <button
                    key={job.id}
                    onClick={() => setSelectedId(job.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-sky-500/60 bg-slate-900 shadow-lg shadow-sky-950/20"
                        : "border-slate-800 bg-slate-900/40 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-200">
                        {job.repo_full_name}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                        #{job.pr_number}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] text-slate-500">
                        {job.head_sha.slice(0, 7)}
                      </span>
                      <VerificationBadge status={job.verification_status} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Detail Panel */}
        <section className="space-y-5">
          {!selectedJob ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
              Select a Pull Request from the left panel to inspect its AST graph, findings, and sandbox verification logs.
            </div>
          ) : (
            <>
              {/* Header Card */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitPullRequest className="h-4 w-4 text-sky-400" />
                      <h2 className="text-lg font-bold text-white">
                        {selectedJob.repo_full_name} #{selectedJob.pr_number}
                      </h2>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-400">
                      Job: {selectedJob.id} &bull; Base: {selectedJob.base_sha.slice(0, 7)} &rarr; Head:{" "}
                      {selectedJob.head_sha.slice(0, 7)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300">
                      Pipeline: {selectedJob.status}
                    </span>
                    <VerificationBadge status={selectedJob.verification_status} />
                  </div>
                </div>

                {selectedJob.review_summary && (
                  <p className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-sm text-slate-300">
                    {selectedJob.review_summary}
                  </p>
                )}

                {selectedJob.error_message && (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-300">
                    {selectedJob.error_message}
                  </div>
                )}
              </div>

              {/* Live SSE Progress Stream */}
              {events.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Live Execution Stream (SSE)
                  </div>
                  <div className="space-y-1.5 font-mono text-xs">
                    {events.map((ev, i) => (
                      <div key={i} className="flex items-center gap-2 text-slate-300">
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-400">
                          {ev.status}
                        </span>
                        <span>{ev.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AST Dependency Slice */}
              <DependencyGraphView stats={selectedJob.graph_stats_json} />

              {/* Identified Bugs */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
                <h3 className="mb-3 text-sm font-semibold text-slate-100">
                  Identified Bugs ({selectedJob.findings_json?.length ?? 0})
                </h3>
                {!selectedJob.findings_json || selectedJob.findings_json.length === 0 ? (
                  <p className="text-xs text-slate-500">No concrete bugs reported for this PR.</p>
                ) : (
                  <div className="space-y-3">
                    {selectedJob.findings_json.map((f, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-rose-300">{f.title}</span>
                          <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] uppercase text-rose-300">
                            {f.severity} &bull; {f.file_path}:{f.line_number}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">{f.root_cause}</p>
                        <p className="text-xs text-slate-400">
                          <strong className="text-slate-300">Evidence:</strong> {f.evidence}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Diffs: Original PR vs Verified Patch */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <DiffViewer
                  title="Original PR Diff"
                  diff={selectedJob.diff_text}
                  emptyText="No diff captured."
                />
                <DiffViewer
                  title="Sandbox-Verified Patch"
                  diff={selectedJob.proposed_patch}
                  emptyText="No verified patch generated."
                />
              </div>

              {/* Docker Sandbox Logs */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200">
                  <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                  Isolated Docker Sandbox Test Output
                </div>
                <pre className="max-h-60 overflow-auto p-4 font-mono text-xs text-slate-300">
                  {selectedJob.test_logs || "No sandbox test output recorded."}
                </pre>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}