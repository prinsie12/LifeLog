/**
 * Architectural side-gutter pattern rails framing the central website column on
 * medium/desktop screens. Uses translucent theme-adaptive ink so the grainy blue
 * sunrise and light/dark surfaces blend seamlessly behind the pattern.
 */
export function WebsiteSideRails() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 hidden md:grid grid-cols-[minmax(2rem,1fr)_minmax(0,76rem)_minmax(2rem,1fr)]"
    >
      <div className="lifelog-side-pattern border-r border-line/70" />
      <div />
      <div className="lifelog-side-pattern border-l border-line/70" />
    </div>
  );
}
