import { useId } from "react";

// Intellsys mark, from the Intellsys design system (Logos / intellsys-mark.svg).
export function IntellsysMark({ size = 20 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  const g = `ig${id}`;
  const m = `im${id}`;
  const stops = [
    ["0", "#17FFFF"], ["0.32", "#04B5FF"], ["0.4", "#00A2FF"], ["0.72", "#0065B5"], ["0.73", "#0064B3"], ["0.77", "#0069B5"],
    ["0.81", "#0077BC"], ["0.86", "#0090C8"], ["0.91", "#00B2D9"], ["0.97", "#00DEEE"], ["1", "#00FFFF"],
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12.02 24C18.64 24 24 18.63 24 12C24 5.37 18.64 0 12.02 0C5.4 0 .04 5.37.04 12C.04 18.63 5.4 24 12.02 24Z" fill={`url(#${g})`} />
      <mask id={m} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="25" style={{ maskType: "alpha" }}>
        <path d="M11.96 24C18.56 24 23.92 18.63 23.92 12C23.92 5.37 18.56 0 11.96 0C5.35 0 0 5.37 0 12C0 18.63 5.35 24 11.96 24Z" fill="#000" />
      </mask>
      <g mask={`url(#${m})`}>
        <path d="M16.18 14.1C17.34 14.1 18.27 13.16 18.27 12C18.27 10.85 17.34 9.91 16.18 9.91C15.03 9.91 14.1 10.85 14.1 12C14.1 13.16 15.03 14.1 16.18 14.1Z" fill="#0187DF" />
        <path d="M16.98 12C16.98 11.55 16.61 11.2 16.18 11.2C15.76 11.2 15.39 11.55 15.39 12C15.39 12.45 15.76 12.8 16.18 12.8C16.61 12.8 16.98 12.45 16.98 12ZM19.57 12C19.57 13.87 18.06 15.39 16.18 15.39C14.31 15.39 12.8 13.87 12.8 12C12.8 10.14 14.31 8.61 16.18 8.61C18.06 8.61 19.57 10.14 19.57 12Z" fill="#fff" />
        <path fillRule="evenodd" clipRule="evenodd" d="M15.35 13.92C14.76 13.67 14.32 13.15 14.15 12.52C10.63 15.55 6.39 18.47 2.49 19.82L3.09 21.56C7.29 20.1 11.74 17.02 15.35 13.92ZM18.16 11.34C17.96 10.73 17.48 10.24 16.88 10.02C17.82 9.1 18.65 8.22 19.34 7.43C19.92 6.75 20.4 6.15 20.75 5.64C21.11 5.12 21.31 4.75 21.38 4.53L23.12 5.13C22.96 5.59 22.64 6.13 22.25 6.7C21.85 7.27 21.33 7.93 20.72 8.64C19.99 9.47 19.13 10.39 18.16 11.34Z" fill="#fff" />
        <path d="M-9.66 2.22C-5.08 2.22-.01 2.71 4.56 3.77C9.09 4.82 13.3 6.47 16.02 8.9L14.28 10.83C12.05 8.83 8.36 7.31 3.97 6.29C-.38 5.29-5.24 4.81-9.66 4.81V2.22Z" fill="#fff" />
      </g>
      <defs>
        <radialGradient id={g} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(8.53 7.35) scale(21.76 21.8)">
          {stops.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
        </radialGradient>
      </defs>
    </svg>
  );
}

/** Footer of the left scaffold: "Powered by Intellsys". */
export function PoweredByIntellsys({ compact = false }: { compact?: boolean }) {
  return compact ? (
    <span title="Powered by Intellsys" className="grid h-10 w-10 place-items-center">
      <IntellsysMark size={22} />
    </span>
  ) : (
    <div className="flex items-center gap-2 px-2 py-3 text-ds-text-subtlest">
      <IntellsysMark size={20} />
      <span className="text-xs leading-4">
        Powered by <span className="font-semibold text-ds-text-subtle">intellsys</span>
      </span>
    </div>
  );
}
