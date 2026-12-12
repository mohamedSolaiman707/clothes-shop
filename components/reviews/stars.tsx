import { Star } from "lucide-react";

// Reviews phase: read-only star row. Renders ONLY from a real average
// (callers pass nothing when there are no approved reviews).
export default function Stars({
  value,
  size = 16,
}: {
  value: number;
  size?: number;
}) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`التقييم ${value} من 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          style={{ width: size, height: size }}
          className={
            star <= Math.round(value)
              ? "fill-amber-400 text-amber-500"
              : "fill-neutral-200 text-neutral-300"
          }
        />
      ))}
    </span>
  );
}
