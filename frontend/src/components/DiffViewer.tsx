interface Props {
  title: string;
  diff: string | null;
  emptyText: string;
}

export function DiffViewer({ title, diff, emptyText }: Props) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
      <div className="border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200">
        {title}
      </div>
      {!diff ? (
        <div className="p-4 text-xs text-slate-500">{emptyText}</div>
      ) : (
        <pre className="max-h-80 overflow-auto p-4 font-mono text-xs leading-relaxed">
          {diff.split("\n").map((line, i) => {
            let lineClass = "text-slate-300";
            if (line.startsWith("+") && !line.startsWith("+++")) {
              lineClass = "bg-emerald-950/50 text-emerald-300 block px-1";
            } else if (line.startsWith("-") && !line.startsWith("---")) {
              lineClass = "bg-rose-950/50 text-rose-300 block px-1";
            } else if (line.startsWith("@@")) {
              lineClass = "text-sky-400 block";
            }
            return (
              <span key={i} className={lineClass}>
                {line}
                {"\n"}
              </span>
            );
          })}
        </pre>
      )}
    </div>
  );
}