export function SandDuneBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Upper soft champagne highlight */}
      <div
        className="absolute -top-32 -left-24 h-[520px] w-[720px] rounded-full opacity-75 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(248,244,236,0.95) 0%, rgba(231,219,201,0.35) 60%, transparent 100%)",
        }}
      />

      {/* Sculpted 3D sand-dune wave curves */}
      <svg
        className="absolute bottom-0 left-0 h-[62vh] w-full min-w-[1100px]"
        viewBox="0 0 1440 520"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <linearGradient id="dune-back" x1="0" y1="0" x2="1440" y2="520" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E7DBC9" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#EFE7DA" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#DFD0BA" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="dune-mid" x1="1440" y1="80" x2="0" y2="520" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8F4EC" stopOpacity="0.85" />
            <stop offset="48%" stopColor="#E7DBC9" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#DFD0BA" stopOpacity="0.78" />
          </linearGradient>
          <linearGradient id="dune-front" x1="0" y1="220" x2="1440" y2="520" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DFD0BA" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#F5F0E8" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#E7DBC9" stopOpacity="0.7" />
          </linearGradient>
        </defs>

        <path
          d="M0 245C240 165 460 175 720 235C990 298 1210 265 1440 170V520H0V245Z"
          fill="url(#dune-back)"
        />
        <path
          d="M0 325C280 260 520 355 830 305C1105 260 1280 205 1440 245V520H0V325Z"
          fill="url(#dune-mid)"
        />
        <path
          d="M0 410C310 345 640 455 960 390C1185 344 1330 365 1440 395V520H0V410Z"
          fill="url(#dune-front)"
        />
      </svg>
    </div>
  );
}
