"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

import {
  QUESTION_STATUS_LABELS,
  type QuestionStatus,
} from "@/lib/reviews";

// Q&A phase: answer questions to publish them on the product page.
// The optional phone (admin-only) enables a manual WhatsApp reply —
// there is no email/notification infra, documented in the report.
interface QuestionRow {
  id: string;
  askerName: string;
  question: string;
  phone: string | null;
  answer: string | null;
  status: QuestionStatus;
  createdAt: string;
  product: { id: string; title: string } | null;
}

const FILTERS: Array<{ key: string; label: string }> = [
  { key: "pending", label: "بانتظار الرد" },
  { key: "answered", label: "تم الرد والنشر" },
  { key: "rejected", label: "مرفوض" },
  { key: "all", label: "الكل" },
];

export default function QuestionsManager() {
  const [filter, setFilter] = useState("pending");
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(
        `/api/admin/questions${filter === "all" ? "" : `?status=${filter}`}`
      );
      setQuestions(res.data.questions ?? []);
      setPendingCount(res.data.pendingCount ?? 0);
    } catch {
      toast.error("حصلت مشكلة واحنا بنحمّل الأسئلة.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const answer = async (id: string) => {
    const text = (answers[id] ?? "").trim();
    if (text.length < 2) {
      toast.error("اكتب الرد الأول.");
      return;
    }
    try {
      await axios.patch(`/api/admin/questions/${id}`, {
        action: "answer",
        answer: text,
      });
      toast.success("اتنشر الرد على صفحة المنتج.");
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? "حصلت مشكلة.");
    }
  };

  const reject = async (id: string) => {
    try {
      await axios.patch(`/api/admin/questions/${id}`, { action: "reject" });
      toast.success("اترفض السؤال.");
      load();
    } catch {
      toast.error("حصلت مشكلة.");
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("تحذف السؤال ده نهائيًا؟")) return;
    try {
      await axios.delete(`/api/admin/questions/${id}`);
      toast.success("اتحذف السؤال.");
      load();
    } catch {
      toast.error("حصلت مشكلة.");
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">
        الأسئلة
        {pendingCount > 0 ? (
          <span className="ms-2 bg-red-600 px-2 py-0.5 align-middle text-sm font-black text-white">
            {pendingCount} بانتظار الرد
          </span>
        ) : null}
      </h1>
      <p className="mt-1 text-sm font-semibold text-neutral-600">
        السؤال بيظهر على صفحة المنتج بعد ما ترد عليه بس. رقم الموبايل (لو
        العميل سابه) للرد اليدوي على واتساب ومبيظهرش للزوار أبدًا.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`border-2 border-ink px-3 py-1.5 text-sm font-black ${
              filter === f.key ? "bg-ink text-paper" : "bg-white"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="mt-6 font-bold">جارٍ التحميل…</p>
      ) : questions.length === 0 ? (
        <p className="mt-6 border-2 border-ink bg-white p-6 text-center font-bold shadow-hard">
          مفيش أسئلة في القائمة دي.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {questions.map((item) => (
            <li
              key={item.id}
              className="border-2 border-ink bg-white p-5 shadow-hard"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="font-black">{item.askerName}</span>
                <span className="bg-paper px-2 py-0.5 text-xs font-black">
                  {QUESTION_STATUS_LABELS[item.status]}
                </span>
                <span className="text-xs font-semibold text-neutral-500">
                  {new Intl.DateTimeFormat("ar-EG", {
                    dateStyle: "medium",
                  }).format(new Date(item.createdAt))}
                </span>
                {item.phone ? (
                  <a
                    href={`https://wa.me/2${item.phone}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-black text-green-700 underline decoration-2 underline-offset-4"
                  >
                    رد على واتساب ({item.phone})
                  </a>
                ) : null}
              </div>
              <p className="mt-2 text-sm font-bold text-neutral-700">
                المنتج: {item.product?.title ?? "—"}
              </p>
              <p className="mt-1 font-semibold leading-relaxed">
                {item.question}
              </p>
              {item.answer ? (
                <div className="mt-3 border-s-4 border-brand bg-paper p-3">
                  <p className="text-xs font-black text-brand">ردك المنشور</p>
                  <p className="mt-1 font-semibold">{item.answer}</p>
                </div>
              ) : null}

              {item.status !== "rejected" ? (
                <div className="mt-3">
                  <textarea
                    value={answers[item.id] ?? item.answer ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    rows={2}
                    maxLength={1000}
                    placeholder="اكتب الرد اللي هيظهر على صفحة المنتج…"
                    className="w-full border-2 border-ink bg-white p-2.5 text-sm font-semibold outline-none focus:shadow-hard"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => answer(item.id)}
                      className="border-2 border-ink bg-green-600 px-4 py-1.5 text-sm font-black text-white shadow-hard transition hover:bg-green-700"
                    >
                      {item.status === "answered"
                        ? "تحديث الرد"
                        : "رد وانشر"}
                    </button>
                    <button
                      type="button"
                      onClick={() => reject(item.id)}
                      className="border-2 border-ink bg-white px-4 py-1.5 text-sm font-black transition hover:bg-paper"
                    >
                      رفض
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      className="border-2 border-ink bg-red-600 px-4 py-1.5 text-sm font-black text-white shadow-hard transition hover:bg-red-700"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => remove(item.id)}
                    className="border-2 border-ink bg-red-600 px-4 py-1.5 text-sm font-black text-white shadow-hard transition hover:bg-red-700"
                  >
                    حذف
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
