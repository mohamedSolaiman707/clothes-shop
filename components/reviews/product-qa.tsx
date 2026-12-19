"use client";

import { useState } from "react";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";
import { MessageCircleQuestion } from "lucide-react";

import type { PublicQuestion } from "@/lib/reviews";
import { useThemeCopy } from "@/components/store-theme-context";

// Q&A phase: answered questions (server-side, approved only) + ask
// form. A new question shows here only after the admin answers it —
// there is no email infra, so the asker is not notified (documented);
// the optional phone lets the owner reply manually on WhatsApp.
export default function ProductQa({
  productId,
  questions,
}: {
  productId: string;
  questions: PublicQuestion[];
}) {
  const copy = useThemeCopy();
  const [askerName, setAskerName] = useState("");
  const [question, setQuestion] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setSending(true);
    try {
      const res = await axios.post("/api/questions", {
        productId,
        askerName,
        question,
        phone: phone.trim() || null,
        website,
      });
      toast.success(res.data?.message ?? "سؤالك وصل.");
      setSent(true);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ?? "حصلت مشكلة واحنا بنبعت السؤال."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mt-12 lg:mt-16" aria-label="أسئلة وأجوبة">
      <h3 className="text-2xl font-extrabold lg:text-3xl">
        أسئلة وأجوبة
        <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
      </h3>

      {questions.length === 0 ? (
        <p className="mt-4 font-semibold text-neutral-600">
          لسه مفيش أسئلة عن القطعة دي — {copy.isKids ? "اسألي وهنرد عليكي هنا" : "اسأل وهنرد عليك هنا"}.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {questions.map((item) => (
            <li
              key={item.id}
              className="border-2 border-ink bg-white p-5 shadow-hard"
            >
              <p className="flex items-start gap-2 font-extrabold">
                <MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                {item.question}
              </p>
              <p className="mt-1 text-xs font-semibold text-neutral-500">
                سألها {item.askerName} —{" "}
                {new Intl.DateTimeFormat("ar-EG", {
                  dateStyle: "medium",
                }).format(new Date(item.createdAt))}
              </p>
              <div className="mt-3 border-s-4 border-brand bg-paper p-3">
                <p className="text-xs font-black text-brand-dark">رد ZOMA</p>
                <p className="mt-1 font-semibold leading-relaxed">
                  {item.answer}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {sent ? (
        <p className="mt-6 border-2 border-ink bg-green-50 p-4 font-bold text-green-800">
          سؤالك وصل، وهيظهر هنا مع الرد.
        </p>
      ) : (
        <div className="mt-6 border-2 border-ink bg-white p-5 shadow-hard">
          <p className="font-extrabold">عندك سؤال عن القطعة؟</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input
              value={askerName}
              onChange={(e) => setAskerName(e.target.value)}
              placeholder="اسمك"
              maxLength={60}
              className="border-2 border-ink bg-white p-2.5 text-sm font-semibold outline-none focus:shadow-hard"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="رقم موبايلك (اختياري — للرد على واتساب)"
              inputMode="tel"
              className="border-2 border-ink bg-white p-2.5 text-sm font-semibold outline-none focus:shadow-hard"
            />
          </div>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="سؤالك…"
            maxLength={500}
            rows={3}
            className="mt-3 w-full border-2 border-ink bg-white p-2.5 text-sm font-semibold outline-none focus:shadow-hard"
          />
          {/* Honeypot: invisible to humans, bots fill it. */}
          <input
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />
          <button
            type="button"
            disabled={sending}
            onClick={submit}
            className="mt-3 border-2 border-ink bg-brand px-6 py-2.5 font-extrabold text-white shadow-hard transition hover:bg-ink disabled:opacity-60"
          >
            {sending ? "جارٍ الإرسال…" : copy.askQuestion}
          </button>
        </div>
      )}
    </section>
  );
}
