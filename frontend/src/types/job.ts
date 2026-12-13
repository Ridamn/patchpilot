export type JobStatus =
  | "QUEUED"
  | "CLONING"
  | "ANALYZING"
  | "VERIFYING"
  | "COMPLETED"
  | "FAILED";

export type VerificationStatus =
  | "PENDING"
  | "VERIFIED"
  | "REJECTED"
  | "INCONCLUSIVE"
  | null;

export interface BugFinding {
  file_path: string;
  line_number: number;
  severity: "critical" | "high" | "medium" | "low";
  title: string;
  root_cause: string;
  evidence: string;
}

export interface GraphStats {
  total_nodes: number;
  total_edges: number;
  changed_symbols: string[];
  callers: string[];
  callees: string[];
  related_tests: string[];
}

export interface ReviewJobSummary {
  id: string;
  repo_full_name: string;
  pr_number: number;
  base_sha: string;
  head_sha: string;
  status: JobStatus;
  verification_status: VerificationStatus;
  github_posted: boolean;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewJobDetail extends ReviewJobSummary {
  review_summary: string | null;
  findings_json: BugFinding[] | null;
  graph_stats_json: GraphStats | null;
  diff_text: string | null;
  proposed_patch: string | null;
  test_logs: string | null;
}

export interface StreamEvent {
  job_id: string;
  status: JobStatus;
  message: string;
}