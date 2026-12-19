// Single source of truth for the store's brand identity.
// ZOMA-ready phase: the storefront is ZOMA only (New Baby..New Life,
// Tanta branch) — header, footer, hero, titles and contact surfaces
// all read from here so the identity can never drift back.
export const STORE_NAME = "ZOMA";

// Latin rendering of the brand, for titles / places that need Latin text.
export const STORE_NAME_LATIN = "ZOMA";

// Brand slogan shown in the hero and footer.
export const STORE_TAGLINE = "New Baby..New Life";

// One-line description used for metadata / footer notes.
export const STORE_DESCRIPTION =
  "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة.";

// Homepage editorial banner copy (kept for the shared component; the
// ZOMA homepage renders its own sections). Baby/kids wording only.
export const EDITORIAL_BADGE = "تشكيلة الموسم";
export const EDITORIAL_HEADLINE = "كل احتياجات البيبي… في مكان واحد";
export const EDITORIAL_TEXT =
  "من حديثي الولادة لحد 3 سنين — لبس ومستلزمات وهدايا، والأسعار واضحة على كل قطعة من غير ما تسألي في الرسايل.";
export const EDITORIAL_CTA_LABEL = "تسوّقي التشكيلة";

// Updates strip copy. No weekly-drop promise — new pieces land when
// they land.
export const UPDATES_BADGE = "قطع جديدة";
export const UPDATES_HEADLINE = "خليكي أول من يعرف بالجديد";
export const UPDATES_TEXT =
  "قطع جديدة بتنزل أول بأول — تابعينا وخليكي جاهزة قبل ما اللي يعجبك يخلص.";

// Real ZOMA branch contact details (طنطا، شارع الأشرف، مول إعمار
// الدلتا، الدور التاني فوق فتح الله). Every customer-facing surface
// reads from these constants / lib/zoma-preset.ts.
// WhatsApp number in international format without "+" or spaces, used
// for https://wa.me/<WHATSAPP_NUMBER> links.
export const WHATSAPP_NUMBER = "201014724372";

// The same number as customers dial/read it locally, for display text.
export const CONTACT_PHONE_DISPLAY = "01014724372";

// No confirmed customer-service email for ZOMA — empty means every
// surface hides the email row instead of showing a wrong address.
export const CONTACT_EMAIL = "";

// Instagram handle shown on the lookbook strip. Leave empty until
// the client confirms the real handle — while empty, no handle text
// is shown anywhere.
export const INSTAGRAM_HANDLE: string = "";

// AI model-photo phase: show a small «صورة مولّدة بالذكاء الاصطناعي»
// note in the product gallery when an AI-generated photo is on screen.
// Default ON (honest presentation); flip to false here to hide it.
export const SHOW_AI_IMAGE_NOTE = true;
