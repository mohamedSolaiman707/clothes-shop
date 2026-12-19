"use client";

// Shared live-search suggestions: debounce 300ms, min 2 chars,
// AbortController cancels stale requests, results cached in
// lib/live-search. Dropdown shows image + title + price; picking a
// product goes straight to it, Enter (form submit) goes to the
// filtered shop. Speed-first: no library, tiny payload (max 8).

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  LIVE_SEARCH_DEBOUNCE_MS,
  fetchLiveSearch,
  shouldLiveSearch,
  type LiveSearchItem,
} from "@/lib/live-search";
import { formatPrice } from "@/lib/format";

export function useLiveSearch(query: string, enabled: boolean) {
  const [items, setItems] = useState<LiveSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    if (!enabled || !shouldLiveSearch(query)) {
      setItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => {
      setLoading(true);
      fetchLiveSearch(query, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) setItems(results);
        })
        .catch(() => {
          /* aborted or offline: keep previous suggestions */
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, LIVE_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  return { items, loading };
}

export function LiveSearchDropdown({
  items,
  loading,
  query,
  onPick,
}: {
  items: LiveSearchItem[];
  loading: boolean;
  query: string;
  onPick?: () => void;
}) {
  if (!shouldLiveSearch(query)) return null;
  if (!loading && items.length === 0) return null;
  return (
    <div
      role="listbox"
      aria-label="اقتراحات البحث"
      className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[#DCE8E1] bg-white shadow-xl"
    >
      {loading && items.length === 0 ? (
        <p className="px-4 py-3 text-sm font-bold text-neutral-500">
          بنبحث لك…
        </p>
      ) : (
        <ul className="max-h-[22rem] overflow-y-auto py-1">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/product/${item.id}`}
                role="option"
                aria-selected="false"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onPick}
                className="flex min-h-11 items-center gap-3 px-3 py-2 text-start transition hover:bg-[#EFF7F2]"
              >
                <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#EFF7F2]">
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt=""
                      fill
                      sizes="44px"
                      loading="lazy"
                      className="object-cover"
                    />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-ink">
                    {item.title}
                  </span>
                  {item.category ? (
                    <span className="block truncate text-xs font-bold text-neutral-500">
                      {item.category}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-sm font-extrabold text-brand-dark">
                  {formatPrice(item.price)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
