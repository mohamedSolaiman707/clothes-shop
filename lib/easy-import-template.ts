// Easy-import phase: downloadable template for the Excel + ZIP import.
// CSV with Arabic headers (opens directly in Excel/Google Sheets and
// can be saved as .xlsx — the import accepts both). One row per
// product; colors/sizes separated by «،» inside one cell; stock is one
// number for every variant or per-size «M:20، L:15». Images go in a
// separate ZIP: a folder per code (TS-BLK/1.jpg) or flat files
// (TS-BLK-1.jpg, TS-BLK-أسود-2.jpg).
// Kids columns (optional, trailing): النوع (بناتي/ولادي/للجميع) and
// العمر من/إلى بالشهور — empty cells leave stored values untouched.
// Fit Engine phase: three OPTIONAL trailing columns — نوع القصة
// (سليم/عادية/أوفرسايز), مطاطية القماش (بدون/خفيفة/عالية) and
// قياسات المقاسات «M:50/42/70» = size:عرض الصدر/عرض الوسط/الطول
// (flat widths cm). Empty cells leave stored fit data untouched.

export const EASY_IMPORT_TEMPLATE_FILENAME = "قالب-استيراد-المنتجات.csv";

export const EASY_IMPORT_TEMPLATE = [
  "الكود,اسم المنتج,السعر,الخصم %,التصنيف,الألوان,المقاسات,المخزون,الوصف,نوع القصة,مطاطية القماش,قياسات المقاسات,النوع,العمر من,العمر إلى",
  'TS-BLK,تيشيرت قطن,450,10,تيشيرتات,"أسود، أبيض","M، L، XL",20,تيشيرت قطن 100% خامة مريحة للبس اليومي,عادية,خفيفة,"M:50/46/70، L:53/49/72، XL:56/52/74",,,',
  'HD-GRY,هودي شتوي,850,,هوديز,رمادي,"L، XL، XXL","L:10، XL:8، XXL:5",هودي تقيل ببطانة فرو من جوه,أوفرسايز,بدون,"L:58/54/70، XL:61/57/72، XXL:64/60/74",,,',
  "PN-BLU,بنطلون جينز,700,15,بناطيل,أزرق,\"32، 34، 36\",15,جينز سليم فيت خامة مطاطية,سليم,عالية,\"32:/41/102، 34:/43/104، 36:/45/106\",,,",
].join("\n");
