// Fit Engine unit checks — run: node scripts/test-fit-engine.mjs
// Transpiles lib/fit-engine.ts with the project's own typescript
// devDependency (no new packages, no build step) and exercises the
// pure recommendation logic: height/weight, usual size, body shape,
// kids, missing measurements (general fallback, lower confidence),
// size-guide fallback, fabric stretch, oversize cut, validation.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "fit-engine-"));
function transpile(name) {
  const source = readFileSync(join(root, "lib", `${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  });
  // Point relative imports at the transpiled siblings.
  const rewritten = outputText.replace(
    /from\s+"\.\/([a-z-]+)"/g,
    'from "./$1.mjs"'
  );
  const modulePath = join(dir, `${name}.mjs`);
  writeFileSync(modulePath, rewritten);
  return modulePath;
}
for (const name of ["fit-engine", "exchange", "sizes", "kids-theme", "easy-import"]) {
  transpile(name);
}
const fit = await import(pathToFileURL(join(dir, "fit-engine.mjs")).href);
const exchange = await import(pathToFileURL(join(dir, "exchange.mjs")).href);
const easyImport = await import(
  pathToFileURL(join(dir, "easy-import.mjs")).href
);

let passed = 0;
let failed = 0;
function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail}`);
  }
}

const SIZES = ["S", "M", "L", "XL"];
// Flat widths: S 47, M 50, L 53, XL 57 (circumference 94/100/106/114)
const MEASUREMENTS = [
  { size: "S", chestCm: 47, waistCm: 38, lengthCm: 64 },
  { size: "M", chestCm: 50, waistCm: 41, lengthCm: 66 },
  { size: "L", chestCm: 53, waistCm: 44, lengthCm: 68 },
  { size: "XL", chestCm: 57, waistCm: 48, lengthCm: 70 },
];
const garment = {
  sizes: SIZES,
  measurements: MEASUREMENTS,
  fitType: "regular",
  fabricStretch: "none",
};

console.log("height/weight + garment measurements");
{
  // 165cm / 57kg → body chest ≈ 98 → M (100 circ, ease ~2…6) or L.
  const r = fit.recommendSize(
    { mode: "height_weight", heightCm: 165, weightKg: 57, preference: "exact" },
    garment
  );
  check("recommends M or L", r && (r.size === "M" || r.size === "L"), JSON.stringify(r));
  check("source is garment", r?.source === "garment");
  check("confidence high but < 100", r.confidence >= 70 && r.confidence < 100, String(r?.confidence));
  check("Arabic reason mentions size", r.reason.includes(r.size));
  check("alternative offered", Boolean(r.alternativeSize));
}
{
  const slim = fit.recommendSize(
    { mode: "height_weight", heightCm: 160, weightKg: 48, preference: "exact" },
    garment
  );
  const fuller = fit.recommendSize(
    { mode: "height_weight", heightCm: 165, weightKg: 85, preference: "exact" },
    garment
  );
  check("lighter shopper gets smaller size", slim.size === "S", JSON.stringify(slim));
  check("fuller shopper gets XL", fuller.size === "XL", JSON.stringify(fuller));
}
{
  const exact = fit.recommendSize(
    { mode: "height_weight", heightCm: 165, weightKg: 62, preference: "exact" },
    garment
  );
  const loose = fit.recommendSize(
    { mode: "height_weight", heightCm: 165, weightKg: 62, preference: "loose" },
    garment
  );
  const order = ["S", "M", "L", "XL"];
  check(
    "loose preference never smaller than exact",
    order.indexOf(loose.size) >= order.indexOf(exact.size),
    `${exact.size} vs ${loose.size}`
  );
}

console.log("missing measurements → honest general fallback");
{
  const profile = { mode: "height_weight", heightCm: 165, weightKg: 57, preference: "exact" };
  const withData = fit.recommendSize(profile, garment);
  const without = fit.recommendSize(profile, { sizes: SIZES });
  check("source is general", without.source === "general");
  check(
    "confidence lower than garment-based",
    without.confidence < withData.confidence,
    `${without.confidence} !< ${withData.confidence}`
  );
  check("basis note admits no measurements", without.basisNote.includes("مفيش قياسات"));
}

console.log("category size guide fallback");
{
  const r = fit.recommendSize(
    { mode: "height_weight", heightCm: 165, weightKg: 57, preference: "exact" },
    {
      sizes: SIZES,
      sizeGuide: {
        columns: ["المقاس", "عرض الصدر (سم)", "الطول (سم)"],
        rows: [
          ["S", "47", "64"],
          ["M", "50", "66"],
          ["L", "53", "68"],
          ["XL", "57", "70"],
        ],
      },
    }
  );
  check("source is size_guide", r.source === "size_guide", JSON.stringify(r));
  check("confidence capped ≤ 76", r.confidence <= 76, String(r.confidence));
}

console.log("fabric stretch + oversize cut");
{
  const profile = { mode: "height_weight", heightCm: 165, weightKg: 68, preference: "exact" };
  const rigid = fit.recommendSize(profile, garment);
  const stretchy = fit.recommendSize(profile, { ...garment, fabricStretch: "high" });
  const order = ["S", "M", "L", "XL"];
  check(
    "high stretch never recommends larger than rigid",
    order.indexOf(stretchy.size) <= order.indexOf(rigid.size),
    `${rigid.size} vs ${stretchy.size}`
  );
  const oversize = fit.recommendSize(profile, { ...garment, fitType: "oversize" });
  check(
    "oversize cut never recommends larger than regular",
    order.indexOf(oversize.size) <= order.indexOf(rigid.size),
    `${rigid.size} vs ${oversize.size}`
  );
  const slimCut = fit.recommendSize(profile, { ...garment, fitType: "slim" });
  check(
    "slim cut never recommends smaller than regular",
    order.indexOf(slimCut.size) >= order.indexOf(rigid.size),
    `${rigid.size} vs ${slimCut.size}`
  );
}

console.log("usual size path");
{
  const tight = fit.recommendSize(
    { mode: "usual_size", usualSize: "M", usualFit: "tight", preference: "exact" },
    garment
  );
  check("usual M tight → L", tight.size === "L", JSON.stringify(tight));
  const loose = fit.recommendSize(
    { mode: "usual_size", usualSize: "L", usualFit: "loose", preference: "exact" },
    garment
  );
  check("usual L loose → M", loose.size === "M", JSON.stringify(loose));
  const exact = fit.recommendSize(
    { mode: "usual_size", usualSize: "M", usualFit: "exact", preference: "exact" },
    garment
  );
  check("usual M exact → M", exact.size === "M", JSON.stringify(exact));
  const numeric = fit.recommendSize(
    { mode: "usual_size", usualSize: "42", usualFit: "exact", preference: "exact" },
    garment
  );
  check("usual 42 converts to L", numeric.size === "L", JSON.stringify(numeric));
  const oversize = fit.recommendSize(
    { mode: "usual_size", usualSize: "L", usualFit: "exact", preference: "exact" },
    { ...garment, fitType: "oversize" }
  );
  check("oversize cut drops a size", oversize.size === "M", JSON.stringify(oversize));
}

console.log("body shape path (no numbers)");
{
  const slim = fit.recommendSize(
    { mode: "body_shape", bodyShape: "slim", preference: "exact" },
    garment
  );
  const full = fit.recommendSize(
    { mode: "body_shape", bodyShape: "full", preference: "exact" },
    garment
  );
  check("slim shape → S/M", slim.size === "S" || slim.size === "M", JSON.stringify(slim));
  check("full shape → XL", full.size === "XL", JSON.stringify(full));
  check("shape confidence capped ≤ 70", slim.confidence <= 70 && full.confidence <= 70);
}

console.log("kids path");
{
  const ageSizes = ["4-5 سنوات", "6-7 سنوات", "8-9 سنوات", "10-11 سنة"];
  const normal = fit.recommendSize(
    { mode: "kids", ageYears: 7, kidHeightCm: 122, preference: "exact" },
    { sizes: ageSizes }
  );
  check("age 7 normal height → 6-7", normal.size === "6-7 سنوات", JSON.stringify(normal));
  const tall = fit.recommendSize(
    { mode: "kids", ageYears: 7, kidHeightCm: 135, preference: "exact" },
    { sizes: ageSizes }
  );
  check("age 7 tall → 8-9", tall.size === "8-9 سنوات", JSON.stringify(tall));
  const byHeight = fit.recommendSize(
    { mode: "kids", ageYears: 8, kidHeightCm: 126, preference: "exact" },
    { sizes: ["116 سم", "128 سم", "140 سم"] }
  );
  check("height-labelled sizes use height", byHeight.size === "128 سم", JSON.stringify(byHeight));
}

console.log("validation");
{
  check(
    "rejects absurd height",
    !fit.validateFitProfile({ mode: "height_weight", heightCm: 60, weightKg: 57 }).ok
  );
  check(
    "rejects missing usual fit",
    !fit.validateFitProfile({ mode: "usual_size", usualSize: "M" }).ok
  );
  check(
    "accepts kids profile",
    fit.validateFitProfile({ mode: "kids", ageYears: 6, kidHeightCm: 115, preference: "loose" }).ok
  );
  check(
    "invalid profile → no recommendation",
    fit.recommendSize({ mode: "height_weight", heightCm: 60, weightKg: 57, preference: "exact" }, garment) === null
  );
  check("no sizes → null", fit.recommendSize(
    { mode: "body_shape", bodyShape: "balanced", preference: "exact" },
    { sizes: [] }
  ) === null);
}

console.log("garment measurement validation (admin)");
{
  const ok = fit.validateGarmentFitInput(
    { fitType: "oversize", fabricStretch: "low", measurements: MEASUREMENTS },
    SIZES
  );
  check("valid admin payload accepted", ok.ok && ok.measurements.length === 4);
  const badSize = fit.validateGarmentFitInput(
    { measurements: [{ size: "XXL", chestCm: 60 }] },
    SIZES
  );
  check("size not on product rejected", !badSize.ok);
  const badValue = fit.validateGarmentFitInput(
    { measurements: [{ size: "M", chestCm: 500 }] },
    SIZES
  );
  check("absurd measurement rejected", !badValue.ok);
  const empty = fit.validateGarmentFitInput({ measurements: [{ size: "M" }] }, SIZES);
  check("empty row dropped, not an error", empty.ok && empty.measurements.length === 0);
  const badFit = fit.validateGarmentFitInput({ fitType: "banana", measurements: [] }, SIZES);
  check("bad fit type rejected", !badFit.ok);
}

console.log("exchange request validation + policy");
{
  check(
    "valid exchange input accepted",
    exchange.validateExchangeRequestInput({
      orderItemId: "item1",
      toSize: "L",
      note: "ضيق",
    }).ok
  );
  check(
    "missing toSize rejected",
    !exchange.validateExchangeRequestInput({ orderItemId: "item1" }).ok
  );
  const now = new Date("2026-12-16T12:00:00Z");
  check(
    "delivered yesterday can exchange",
    exchange.canRequestExchange(
      { status: "delivered", statusChangedAt: "2026-12-15T12:00:00Z" },
      now
    ).ok
  );
  check(
    "not delivered cannot exchange",
    !exchange.canRequestExchange({ status: "shipped" }, now).ok
  );
  check(
    "delivered 20 days ago is outside the window",
    !exchange.canRequestExchange(
      { status: "delivered", statusChangedAt: "2026-11-26T12:00:00Z" },
      now
    ).ok
  );
}

console.log("excel import fit columns");
{
  const parsed = easyImport.parseEasyImportSheet([
    [
      "الكود", "اسم المنتج", "السعر", "التصنيف", "المقاسات",
      "نوع القصة", "مطاطية القماش", "قياسات المقاسات",
    ],
    [
      "TS-1", "تيشيرت قطن", "450", "تيشيرتات", "M، L",
      "أوفرسايز", "خفيفة", "M:50/42/70، L:53//72",
    ],
    [
      "TS-2", "هودي شتوي", "850", "هوديز", "L، XL",
      "", "", "",
    ],
    [
      "TS-3", "بنطلون جينز", "700", "بناطيل", "32، 34",
      "banana", "", "",
    ],
  ]);
  check("two valid rows, one Arabic row error",
    parsed.products.length === 2 && parsed.errors.length === 1,
    JSON.stringify(parsed));
  const first = parsed.products[0];
  check("fit type parsed", first.fitType === "oversize");
  check("stretch parsed", first.fabricStretch === "low");
  check(
    "measurements parsed incl. empty waist",
    first.garmentMeasurements?.length === 2 &&
      first.garmentMeasurements[0].chestCm === 50 &&
      first.garmentMeasurements[1].waistCm === null &&
      first.garmentMeasurements[1].lengthCm === 72,
    JSON.stringify(first.garmentMeasurements)
  );
  check(
    "empty fit cells stay undefined (stored data untouched)",
    parsed.products[1].fitType === undefined &&
      parsed.products[1].garmentMeasurements === undefined
  );
}


// ---- Fit-simple: brand calibration / deviation / gating / bias ----
{
  const CAL = fit.DEFAULT_BRAND_CALIBRATION;
  const hw = (heightCm, weightKg, extra = {}) => ({
    mode: "height_weight", heightCm, weightKg, preference: "exact", ...extra,
  });
  const garment = (extra = {}) => ({
    sizes: ["S", "M", "L", "XL", "XXL"], calibration: CAL, ...extra,
  });

  const basic = fit.recommendSize(hw(165, 70), garment());
  check("calibration: 165/70 -> L", basic.size === "L", JSON.stringify(basic));
  check("calibration: source + honest basis",
    basic.source === "calibration" && basic.basisNote.includes("معايرة"));
  check("calibration: confidence below garment-measurement cap",
    basic.confidence <= 82, String(basic.confidence));

  const between = fit.recommendSize(hw(165, 63), garment());
  check("gating: near ceiling -> between sizes, larger recommended",
    between.betweenSizes === true && between.size === "L" &&
      between.alternativeSize === "M",
    JSON.stringify(between));
  check("gating: between-sizes confidence honestly lower",
    between.confidence < basic.confidence, String(between.confidence));
  check("gating: exchange note shown", between.reason.includes("الاستبدال سهل"));

  const smallDev = fit.recommendSize(hw(165, 70), garment({ deviation: "small" }));
  check("deviation small -> one size up (XL)", smallDev.size === "XL", JSON.stringify(smallDev));
  const largeDev = fit.recommendSize(hw(165, 68), garment({ deviation: "large" }));
  check("deviation large -> one size down (M)", largeDev.size === "M", JSON.stringify(largeDev));

  const bias = fit.computeFitBias({ reviewSmall: 3, exchangeUp: 2 });
  check("bias: 5 small signals -> runs small",
    bias.direction === "small" && bias.signals === 5, JSON.stringify(bias));
  check("bias: below threshold -> no call",
    fit.computeFitBias({ reviewSmall: 4 }).direction === null);
  check("bias: split signals -> no call",
    fit.computeFitBias({ reviewSmall: 3, reviewLarge: 3 }).direction === null);
  const biased = fit.recommendSize(hw(165, 72), garment({ bias }));
  const unbiased = fit.recommendSize(hw(165, 72), garment());
  check("bias adjusts recommendation up + honest note",
    unbiased.size === "L" && biased.size === "XL" &&
      typeof biased.biasNote === "string" && biased.biasNote.includes("تلبيسه صغير"),
    JSON.stringify({ biased, unbiased }));
  check("no bias data -> no bias note", !unbiased.biasNote);

  const circ = fit.recommendSize(hw(165, 70, { chestCircCm: 110 }), garment());
  check("real chest circumference shifts size + raises confidence basis",
    circ.size === "XL" && circ.confidence > basic.confidence,
    JSON.stringify(circ));
  check("circumference validation rejects nonsense",
    !fit.validateFitProfile(hw(165, 70, { chestCircCm: 200 })).ok);
  check("circumference optional + saved in profile",
    fit.validateFitProfile(hw(165, 70, { chestCircCm: 92 })).profile.chestCircCm === 92);

  const beyond = fit.recommendSize(hw(165, 120), garment());
  check("beyond largest ceiling -> largest size, low confidence, plain words",
    beyond.size === "XXL" && beyond.confidence <= 50 &&
      beyond.reason.includes("أكبر مقاس"),
    JSON.stringify(beyond));

  const ml = fit.recommendSize(hw(165, 66), {
    sizes: ["ML", "XL", "XXL"], calibration: CAL,
  });
  check("ML label calibrated as M/L midpoint", ml.size === "ML", JSON.stringify(ml));

  const tall = fit.recommendSize(hw(180, 80), garment());
  const short = fit.recommendSize(hw(160, 80), garment());
  check("same weight: taller fits smaller size than shorter",
    tall.size === "L" && short.size === "XXL",
    JSON.stringify({ tall, short }));

  const measured = fit.recommendSize(hw(165, 70), garment({
    measurements: [
      { size: "S", chestCm: 47 }, { size: "M", chestCm: 50 },
      { size: "L", chestCm: 53 }, { size: "XL", chestCm: 57 },
      { size: "XXL", chestCm: 60 },
    ],
  }));
  check("garment measurements still beat calibration",
    measured.source === "garment", JSON.stringify(measured));

  const usualDev = fit.recommendSize(
    { mode: "usual_size", usualSize: "M", usualFit: "exact", preference: "exact" },
    garment({ deviation: "small" })
  );
  check("usual-size path: small deviation shifts up",
    usualDev.size === "L" && usualDev.source === "calibration",
    JSON.stringify(usualDev));

  check("calibration validation: weights must rise with size",
    !fit.validateBrandCalibration([
      { size: "M", maxWeightKg: 75 }, { size: "L", maxWeightKg: 65 },
    ]).ok);
  check("calibration validation: cleared rows dropped",
    fit.validateBrandCalibration([
      { size: "M", maxWeightKg: 65 }, { size: "L", maxWeightKg: null },
    ]).calibration.length === 1);
  check("calibration read from stored JSON string",
    fit.cleanBrandCalibration(JSON.stringify(CAL)).length === CAL.length);
  check("calibration ceiling: numeric 42 maps to L",
    fit.calibrationCeilingKg("42", CAL) === 75);
  check("garment fit input carries deviation",
    fit.validateGarmentFitInput({ deviation: "small", measurements: [] }).deviation === "small");
  check("garment fit input rejects bad deviation",
    !fit.validateGarmentFitInput({ deviation: "banana", measurements: [] }).ok);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
