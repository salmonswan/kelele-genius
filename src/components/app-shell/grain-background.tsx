// The grainy texture that sits behind every page of the platform. Fixed and
// behind everything, so page content scrolls over it. Pages that draw their
// own solid background hide it, so full-screen flows (the application) leave
// theirs transparent. The picture has soft light and dark patches as well as
// grain, so it cannot be a small repeated square: the edges show. It is grey
// WebP because the 7.5 MB colour PNG it replaced slowed every first visit.
export function GrainBackground() {
  return (
    <div
      className="fixed inset-0 -z-10 pointer-events-none opacity-[0.35] bg-[url('/images/grain.webp')] bg-cover bg-center"
      aria-hidden
    />
  );
}
