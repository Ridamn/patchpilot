interface Props {
  title: string;
  diff: string | null;
  emptyText: string;
  highlighted?: boolean;
}

export function DiffViewer({ title, diff, emptyText, highlighted = false }: Props) {
  return (
    <div
      className={`card-code-dark overflow-hidden rounded-[22px] transition-all duration-300 ${
        highlighted ? "ring-2 ring-[#FAD673]/70" : ""
      }`}
    >
      {/* Subtle Top Header Bar */}
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#2C2C2E] px-4 py-3">
        <span className="text-[13px] font-semibold tracking-tight text-zinc-100">
          {title}
        </span>
        {diff && (
          <span className="font-mono text-[10.5px] text-zinc-400">
            unified diff
          </span>
        )}
      </div>

      {!diff ? (
        <div className="p-4 font-mono text-[12.5px] text-zinc-400">{emptyText}</div>
      ) : (
        <pre className="code-scroll max-h-72 overflow-auto py-3 font-mono text-[12.5px] leading-[1.6]">
          {diff.split("\n").map((line, i) => {
            let rowClass = "px-4 text-zinc-300";

            if (line.startsWith("+") && !line.startsWith("+++")) {
              rowClass = "bg-[#22C55E]/[0.18] px-4 text-emerald-300";
            } else if (line.startsWith("-") && !line.startsWith("---")) {
              rowClass = "bg-[#EF4444]/[0.18] px-4 text-rose-300";
            } else if (line.startsWith("@@")) {
              rowClass = "px-4 text-sky-400";
            } else if (
              line.startsWith("diff --git") ||
              line.startsWith("index ") ||
              line.startsWith("---") ||
              line.startsWith("+++")
            ) {
              rowClass = "px-4 text-zinc-400";
            }

            return (
              <div key={i} className={`whitespace-pre ${rowClass}`}>
                {line || " "}
              </div>
            );
          })}
        </pre>
      )}
    </div>
  );
}
