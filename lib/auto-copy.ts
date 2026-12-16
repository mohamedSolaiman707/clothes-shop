// Smart-admin phase: automatic product copy («اكتبلي الوصف») —
// fact-only template engine, free, no paid vision/AI API. It writes
// ONLY from known product facts (name, category, colors, sizes,
// price, fit deviation/cut/stretch, existing description text).
// Fabric, origin and quality are NEVER invented: when unknown they
// become a bracketed prompt «[اكتب نوع القماش هنا]» for the admin
// to fill or delete during review. Nothing saves without the
// admin's explicit approval per field.

export interface CopyFacts {
  id: string;
  title: string;
  category?: string | null;
  colors?: string[] | null;
  sizes?: string[] | null;
  price?: number | null;
  finalPrice?: number | null;
  discount?: number | null;
  fitType?: string | null; // slim | regular | oversize
  fabricStretch?: string | null; // none | low | high
  fitDeviation?: string | null; // small | true | large
  existingDescription?: string | null;
}

export interface GeneratedCopy {
  description: string;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  altText: string;
  /** Bracketed prompts the admin still needs to fill/delete. */
  prompts: string[];
}

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const uniq = (arr: string[]) => Array.from(new Set(arr.map(clean).filter(Boolean)));

/** Deterministic variant pick by product id — same product, same
 *  phrasing every time; different products read differently. */
function pick<T>(id: string, options: T[]): T {
  let h = 0;
  for (const ch of id || "x") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return options[h % options.length];
}

const FIT_WORDS: Record<string, string> = {
  slim: "قصّة سليم مظبوطة على الجسم",
  regular: "قصّة عادية مريحة",
  oversize: "قصّة أوفرسايز واسعة",
};
const STRETCH_WORDS: Record<string, string> = {
  low: "القماش فيه مطاطية خفيفة لراحة الحركة",
  high: "القماش مطاطي وبيتحرك معاكي",
};
const DEVIATION_WORDS: Record<string, string> = {
  small: "التلبيس صغير شوية، لو بين مقاسين خدي الأكبر",
  large: "التلبيس واسع شوية، لو بين مقاسين خدي الأصغر",
};

export const SEO_TITLE_MAX = 60;
export const SEO_DESC_MAX = 160;

function clamp(text: string, max: number): string {
  const t = clean(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

export function generateCopy(facts: CopyFacts): GeneratedCopy {
  const title = clean(facts.title) || "منتج";
  const category = clean(facts.category);
  const colors = uniq(facts.colors ?? []);
  const sizes = uniq(facts.sizes ?? []);
  const price =
    facts.finalPrice && facts.finalPrice > 0
      ? facts.finalPrice
      : facts.price && facts.price > 0
        ? facts.price
        : null;
  const prompts: string[] = [];

  const opener = pick(facts.id, [
    `${title} — قطعة عملية تنفع كل يوم.`,
    `لو بتدوري على ${title} يليق على أكتر من لوك، دي اختيارك.`,
    `${title} بتصميم بسيط يمشي مع دولابك كله.`,
  ]);

  const detailBits: string[] = [];
  if (category) detailBits.push(`من تصنيف ${category}`);
  if (colors.length > 0) detailBits.push(`متاح بألوان: ${colors.join("، ")}`);
  if (sizes.length > 0) detailBits.push(`والمقاسات: ${sizes.join("، ")}`);
  const fitWord = facts.fitType ? FIT_WORDS[facts.fitType] : undefined;
  if (fitWord) detailBits.push(fitWord);
  const stretchWord = facts.fabricStretch
    ? STRETCH_WORDS[facts.fabricStretch]
    : undefined;
  if (stretchWord) detailBits.push(stretchWord);
  const deviationWord = facts.fitDeviation
    ? DEVIATION_WORDS[facts.fitDeviation]
    : undefined;

  // Existing admin-written text is a fact source — keep its first
  // real sentence instead of discarding the owner's own words.
  const existing = clean(facts.existingDescription);
  const existingSentence =
    existing.length >= 20 ? existing.split(/[.!؟\n]/)[0].trim() : "";

  prompts.push("[اكتب نوع القماش هنا — مثال: قطن 100%]");
  const fabricPrompt = prompts[0];

  const sizeHelp = pick(facts.id + "s", [
    "مش متأكد من مقاسك؟ استخدم مساعد المقاس في الصفحة وهيقولك مقاسك على طول.",
    "محتار في المقاس؟ مساعد المقاس عندنا بيحسبهولك من طولك ووزنك.",
  ]);

  const descriptionParts = [
    opener,
    detailBits.length > 0 ? detailBits.join("، ") + "." : "",
    existingSentence ? existingSentence + "." : "",
    `الخامة: ${fabricPrompt}.`,
    deviationWord ? deviationWord + "." : "",
    sizeHelp,
    "الدفع عند الاستلام، واستبدال المقاس متاح حسب سياسة المتجر.",
  ].filter(Boolean);
  const description = descriptionParts.join("\n");

  const seoTitle = clamp(
    category ? `${title} | ${category}` : title,
    SEO_TITLE_MAX
  );
  const seoBits = [
    `اشتري ${title}`,
    colors.length > 0 ? `بألوان ${colors.join(" و")}` : "",
    sizes.length > 0 ? `مقاسات ${sizes.join("، ")}` : "",
    price ? `بسعر ${Math.round(price)} جنيه` : "",
    "دفع عند الاستلام وشحن لكل المحافظات.",
  ].filter(Boolean);
  const seoDescription = clamp(seoBits.join(" — "), SEO_DESC_MAX);

  const keywords = uniq([
    title,
    category,
    ...colors.map((c) => `${title} ${c}`),
    category ? `${category} اونلاين` : "",
    "ملابس مصر",
    "دفع عند الاستلام",
  ]).slice(0, 10);

  const altText = clamp(
    [title, colors[0] ? `لون ${colors[0]}` : "", category]
      .filter(Boolean)
      .join(" — "),
    125
  );

  return { description, seoTitle, seoDescription, keywords, altText, prompts };
}

/** A product needs copy when description is thin or SEO fields empty. */
export function needsCopy(p: {
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
}): boolean {
  return (
    clean(p.description).length < 60 ||
    !clean(p.seoTitle) ||
    !clean(p.seoDescription)
  );
}

/** True when generated copy still contains a [...] prompt to fill. */
export function hasBracketPlaceholder(text: string | null | undefined): boolean {
  return /\[[^\]]+\]/.test(String(text ?? ""));
}

export const BRACKET_PLACEHOLDER_ERROR =
  "فيه جزء بين قوسين [...] لسه ما اتملاش — املا نوع القماش أو امسح القوسين قبل الحفظ.";
