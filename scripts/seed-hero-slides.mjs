// ZOMA hero carousel seed: copy the 3 default slides into Billboard
// rows ONCE so the admin can replace/reorder/disable each one from
// "بانرات وشرائح الهيرو". Idempotent and admin-respecting: if any
// showInHero row already exists (seeded or admin-made, enabled or
// disabled) it changes nothing, so re-running never resurrects a
// slide the admin removed or disabled.
//
//   npm run seed:hero
//
// Uses DATABASE_URL from the environment / .env (Prisma default).
// No secrets are printed. Until this runs, the storefront shows the
// same 3 slides from lib/hero-carousel DEFAULT_HERO_SLIDES.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// Mirrors lib/hero-carousel DEFAULT_HERO_SLIDES (standalone script,
// no TS build). Licensed photos already in the repo; see
// public/images/hero/CREDITS.md and public/images/categories/CREDITS.md.
const DEFAULT_SLIDES = [
  {
    billboard: "كل احتياجاتك انتي والبيبي في مكان واحد",
    imageURL: "/images/hero/mother-baby.jpg",
    subtitle: "لبس ومستلزمات وعربيات وهدايا، والأسعار واضحة على كل قطعة.",
    ctaLabel: "تسوقي الآن",
    ctaHref: "/shop",
    sortOrder: 0,
  },
  {
    billboard: "أساسيات المولود من أول يوم",
    imageURL: "/images/categories/newborn.jpg",
    subtitle: "قطع ناعمة لحديثي الولادة، ومقاس طفلك بنرشحه لك قبل ما تطلبي.",
    ctaLabel: "تسوّقي حديثي الولادة",
    ctaHref: "/shop?age=newborn",
    sortOrder: 1,
  },
  {
    billboard: "هدية بيبي جاهزة توصل لباب البيت",
    imageURL: "/images/categories/gifts.jpg",
    subtitle: "اختاري القطعة وسيبي التغليف وكارت الإهداء علينا.",
    ctaLabel: "تسوّقي الهدايا",
    ctaHref: "/shop?age=newborn",
    sortOrder: 2,
  },
];

async function main() {
  const existing = await db.billboard.count({ where: { showInHero: true } });
  if (existing > 0) {
    console.log(`hero slides already present (${existing}); nothing seeded.`);
    return;
  }
  for (const slide of DEFAULT_SLIDES) {
    await db.billboard.create({
      data: { ...slide, enabled: true, showInHero: true },
    });
    console.log(`seeded hero slide: ${slide.billboard}`);
  }
  console.log(`done. ${DEFAULT_SLIDES.length} hero slides seeded; edit/disable them from admin billboards.`);
}

main()
  .catch((error) => {
    console.error("seed:hero failed:", error?.message ?? error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
