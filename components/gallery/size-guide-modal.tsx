"use client";

// Creative product-display phase (Part 2): «دليل المقاسات» modal.
// Renders the category's owner-entered size-guide table exactly as
// stored (no invented units or measurements), RTL, horizontally
// scrollable on mobile with the size column pinned. Closes on
// backdrop, close button or Esc; scroll locked; focus managed.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Ruler, X } from "lucide-react";

import type { SizeGuide } from "@/types";

interface SizeGuideModalProps {
  guide: SizeGuide;
  onClose: () => void;
}

const SizeGuideModal: React.FC<SizeGuideModalProps> = ({ guide, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="دليل المقاسات"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="max-h-[88svh] w-full max-w-lg overflow-y-auto border-2 border-ink bg-paper shadow-hard"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between border-b-2 border-ink bg-paper px-4 py-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Ruler size={20} strokeWidth={2.6} aria-hidden />
            دليل المقاسات
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="إغلاق دليل المقاسات"
            className="flex h-10 w-10 items-center justify-center border-2 border-ink bg-white transition hover:bg-brand hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X size={20} strokeWidth={2.6} />
          </button>
        </div>

        <div className="px-4 py-4">
          <p className="text-sm font-bold leading-relaxed text-neutral-600">
            قارن قياساتك مع الجدول واختر المقاس الأقرب ليك — ولو محتار بين
            مقاسين، الأكبر غالبًا بيكون أريح.
          </p>
          <div className="mt-3 overflow-x-auto border-2 border-ink bg-white">
            <table className="w-full min-w-[320px] border-collapse text-sm">
              <thead>
                <tr className="bg-ink text-paper">
                  {guide.columns.map((column, i) => (
                    <th
                      key={i}
                      scope="col"
                      className={`whitespace-nowrap px-3 py-2.5 text-start font-extrabold ${
                        i === 0
                          ? "sticky start-0 bg-ink"
                          : ""
                      }`}
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {guide.rows.map((row, r) => (
                  <tr
                    key={r}
                    className={r % 2 === 1 ? "bg-paper" : "bg-white"}
                  >
                    {guide.columns.map((_, c) => (
                      <td
                        key={c}
                        className={`whitespace-nowrap border-t border-neutral-200 px-3 py-2.5 ${
                          c === 0
                            ? `sticky start-0 font-extrabold ${
                                r % 2 === 1 ? "bg-paper" : "bg-white"
                              }`
                            : "font-bold text-neutral-700"
                        }`}
                      >
                        {row[c] ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SizeGuideModal;
