// The grainy texture that sits behind every page of the platform. Fixed and
// behind everything, so page content scrolls over it. Pages that draw their
// own solid background hide it, so full-screen flows (the application) leave
// theirs transparent.
export function GrainBackground() {
  return (
    <div
      className="fixed inset-0 -z-10 pointer-events-none opacity-[0.35] bg-[url('/images/noise-light3.png')] bg-cover bg-center"
      aria-hidden
    />
  );
}
