// Admin-speed: instant skeleton while an admin page streams, so
// navigation never feels frozen on a slow query.
export default function AdminLoading() {
  return (
    <div
      className="p-4 mt-2 w-full max-w-6xl mx-auto animate-pulse"
      aria-busy="true"
      aria-label="جاري تحميل لوحة التحكم"
    >
      <div className="h-8 w-48 rounded bg-neutral-200 mb-2" />
      <div className="h-4 w-72 rounded bg-neutral-100 mb-6" />
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-neutral-100" />
        ))}
      </div>
      <div className="h-48 rounded-xl bg-neutral-100 mt-4" />
    </div>
  );
}
