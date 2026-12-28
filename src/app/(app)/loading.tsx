export default function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Opening…</span>
      <div className="wait mb-5 h-10 w-56" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="wait h-[104px]" />)}
      </div>
      <div className="wait h-72" />
    </div>
  );
}
