// Single source of truth for the store's brand identity.
// The store is branded «زيّ» (ZAYY); the header, footer, hero and page
// titles all read from here, so a future rename stays a one-line edit.
export const STORE_NAME = "زيّ";

// Latin rendering of the brand, for titles / places that need Latin text.
export const STORE_NAME_LATIN = "ZAYY";

// Short streetwear-style tagline shown in the hero and footer.
export const STORE_TAGLINE = "ستايل الشارع… لحد باب بيتك";

// One-line description used for metadata / footer notes.
export const STORE_DESCRIPTION =
  "زيّ — متجر ملابس شبابي أونلاين، أحدث صيحات الستريت وير مع شحن داخل مصر ودفع عند الاستلام.";

// Homepage-wow phase: editorial campaign banner copy (homepage split
// section). Edit the words here — the section reads them from this file,
// so a campaign change never needs a component edit.
export const EDITORIAL_BADGE = "تشكيلة الموسم";
export const EDITORIAL_HEADLINE = "لبس الشارع… معمول يعيش";
export const EDITORIAL_TEXT =
  "قطع أساسية بتفاصيل مظبوطة، من أول هودي لآخر بنطلون. اختار اللوك اللي يشبهك وخليه يعبّر عنك كل يوم.";
export const EDITORIAL_CTA_LABEL = "تسوّق التشكيلة";

// Homepage-wow phase: "new drops" updates strip copy.
// Hardening: no weekly-drop promise — new pieces land when they land.
export const UPDATES_BADGE = "قطع جديدة";
export const UPDATES_HEADLINE = "خليك أول من يعرف بالدروبات الجديدة";
export const UPDATES_TEXT =
  "قطع جديدة بتنزل أول بأول — تابعنا وخليك جاهز قبل ما اللي يعجبك يخلص.";

// Real customer-service contact details. Every customer-facing surface
// (contact page, homepage WhatsApp CTA) reads from these constants, so a
// future change stays a one-line edit here.
// WhatsApp number in international format without "+" or spaces, used
// for https://wa.me/<WHATSAPP_NUMBER> links.
export const WHATSAPP_NUMBER = "201014250577";

// The same number as customers dial/read it locally, for display text.
export const CONTACT_PHONE_DISPLAY = "01014250577";

// Customer-service email, used for mailto: links and display text.
export const CONTACT_EMAIL = "zayy@gmail.com";

// Instagram handle shown on the lookbook strip (e.g. "@zayy.eg").
// Leave empty until the client confirms the real handle — while empty,
// no handle text is shown anywhere.
export const INSTAGRAM_HANDLE: string = "";

// AI model-photo phase: show a small «صورة مولّدة بالذكاء الاصطناعي»
// note in the product gallery when an AI-generated photo is on screen.
// Default ON (honest presentation); flip to false here to hide it.
export const SHOW_AI_IMAGE_NOTE = true;
