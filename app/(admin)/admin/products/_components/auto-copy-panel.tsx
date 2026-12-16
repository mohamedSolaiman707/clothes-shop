"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

import {
  BRACKET_PLACEHOLDER_ERROR,
  generateCopy,
  hasBracketPlaceholder,
  type GeneratedCopy,
} from "@/lib/auto-copy";

// Smart-admin phase: «اكتبلي الوصف» on product edit. Generates from
// known facts only (never invents fabric/origin/quality — unknown
// bits stay as bracketed prompts), admin edits and approves each
// field before anything saves. Existing text is never overwritten
// without the explicit approve button.

interface Props {
  productId: string;
  title: string;
  category?: string;
  colors?: string[];
  sizes: string[];
  price?: number;
  description?: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  fitType?: string | null;
  fabricStretch?: string | null;
  fitDeviation?: string | null;
  onSaved?: () => void;
}

export default function AutoCopyPanel(props: Props) {
  const [draft, setDraft] = useState<GeneratedCopy | null>(null);
  const [saving, setSaving] = useState(false);

  const generate = () => {
    setDraft(
      generateCopy({
        id: props.productId,
        title: props.title,
        category: props.category,
        colors: props.colors,
        sizes: props.sizes,
        price: props.price,
        fitType: props.fitType,
        fabricStretch: props.fabricStretch,
        fitDeviation: props.fitDeviation,
        existingDescription: props.description,
      })
    );
  };

  const approve = async () => {
    if (!draft) return;
    if (
      hasBracketPlaceholder(draft.description) ||
      hasBracketPlaceholder(draft.seoTitle) ||
      hasBracketPlaceholder(draft.seoDescription)
    ) {
      toast.error(BRACKET_PLACEHOLDER_ERROR);
      return;
    }
    setSaving(true);
    try {
      await axios.post("/api/admin/smart-admin", {
        productId: props.productId,
        description: draft.description,
        seoTitle: draft.seoTitle,
        seoDescription: draft.seoDescription,
      });
      toast.success("اتحفظ الوصف والـSEO");
      setDraft(null);
      props.onSaved?.();
    } catch {
      toast.error("الحفظ ما نفعش، حاول تاني");
    } finally {
      setSaving(false);
    }
  };

  const set = (patch: Partial<GeneratedCopy>) =>
    setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <section className="w-full max-w-3xl border-2 border-neutral-800 bg-white p-4 mt-6">
      <h2 className="font-black text-lg">اكتبلي الوصف ✍️</h2>
      <p className="text-sm text-neutral-600 mt-1">
        بيكتب وصف وSEO من بيانات المنتج الحقيقية بس، من غير ما يخترع خامة
        أو جودة. راجع وعدّل، ومفيش حاجة بتتحفظ غير لما تعتمد.
      </p>
      {!draft ? (
        <button
          onClick={generate}
          className="mt-3 bg-neutral-900 text-white font-black px-5 py-2.5"
        >
          اكتبلي الوصف
        </button>
      ) : (
        <div className="mt-3 space-y-3">
          <label className="block text-sm font-bold">
            وصف المنتج
            <textarea
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              rows={7}
              className="mt-1 w-full border-2 border-neutral-300 p-3 font-normal"
            />
          </label>
          <label className="block text-sm font-bold">
            عنوان SEO
            <input
              value={draft.seoTitle}
              onChange={(e) => set({ seoTitle: e.target.value })}
              className="mt-1 w-full border-2 border-neutral-300 px-3 py-2 font-normal"
            />
          </label>
          <label className="block text-sm font-bold">
            وصف SEO
            <textarea
              value={draft.seoDescription}
              onChange={(e) => set({ seoDescription: e.target.value })}
              rows={2}
              className="mt-1 w-full border-2 border-neutral-300 p-3 font-normal"
            />
          </label>
          <p className="text-xs text-neutral-500">
            كلمات مفتاحية: {draft.keywords.join("، ")} • نص الصورة البديل:{" "}
            {draft.altText}
          </p>
          <div className="flex gap-3">
            <button
              onClick={approve}
              disabled={saving}
              className="bg-neutral-900 text-white font-black px-5 py-2.5 disabled:opacity-50"
            >
              اعتمد واحفظ
            </button>
            <button
              onClick={() => setDraft(null)}
              className="border-2 border-neutral-300 font-black px-5 py-2.5 bg-white"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
