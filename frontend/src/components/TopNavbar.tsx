import { RefreshCw, ShieldCheck, User } from "lucide-react";

export type NavSection = "dashboard" | "reviews" | "ast" | "sandbox";
export type ViewMode = "live" | "history";

interface TopNavbarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  totalJobs: number;
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "reviews", label: "PR Reviews" },
  { id: "ast", label: "AST Graph" },
  { id: "sandbox", label: "Sandbox" },
];

export function TopNavbar({
  activeSection,
  onSelectSection,
  viewMode,
  onChangeViewMode,
  onRefresh,
  isRefreshing,
  totalJobs,
}: TopNavbarProps) {
  return (
    <header className="sticky top-0 z-30 pt-4 pb-2 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 rounded-[20px] bg-white/95 px-5 py-3 shadow-[0_14px_34px_-12px_rgba(45,35,20,0.09)] ring-1 ring-[#1C1917]/[0.06] backdrop-blur-md">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#173357] to-[#0E223D] text-sky-200 shadow-sm ring-1 ring-black/10">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <h1 className="text-[16px] font-bold tracking-[-0.02em] text-[#141413]">
              PatchPilot
            </h1>
            <p className="hidden text-[11.5px] font-medium text-[#6E6A63] sm:block">
              AST-Aware Autonomous Codebase Debugger &amp; Verified PR Reviewer
            </p>
          </div>
        </div>

        {/* Center: Clean Horizontal Navigation Links */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`rounded-full px-3.5 py-1.5 text-[13px] transition-colors ${
                  isActive
                    ? "bg-[#F5F0E8] font-semibold text-[#141413]"
                    : "font-medium text-[#6E6A63] hover:bg-[#F5F0E8]/60 hover:text-[#141413]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Segmented Live/History Toggle, Solid Black Refresh Pill & Profile Icon */}
        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-full bg-[#EFEAE1] p-1 ring-1 ring-black/[0.04]"
            role="group"
            aria-label="Stream mode"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode("live")}
              className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-all ${
                viewMode === "live"
                  ? "bg-white text-[#141413] shadow-sm"
                  : "text-[#6E6A63] hover:text-[#141413]"
              }`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode("history")}
              className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-all ${
                viewMode === "history"
                  ? "bg-white text-[#141413] shadow-sm"
                  : "text-[#6E6A63] hover:text-[#141413]"
              }`}
            >
              History
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141413] px-4 py-1.5 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-[#2A2927] active:scale-[0.98]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            title={`${totalJobs} tracked PR job${totalJobs === 1 ? "" : "s"}`}
            onClick={() => onSelectSection("reviews")}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#1C1917]/[0.08] bg-[#FAF8F4] text-[#6E6A63] transition hover:bg-[#F1ECE3] hover:text-[#141413]"
          >
            <User className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
