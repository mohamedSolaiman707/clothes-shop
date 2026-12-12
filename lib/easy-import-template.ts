// Easy-import phase: downloadable template for the Excel + ZIP import.
// CSV with Arabic headers (opens directly in Excel/Google Sheets and
// can be saved as .xlsx — the import accepts both). One row per
// product; colors/sizes separated by «،» inside one cell; stock is one
// number for every variant or per-size «M:20، L:15». Images go in a
// separate ZIP: a folder per code (TS-BLK/1.jpg) or flat files
// (TS-BLK-1.jpg, TS-BLK-أسود-2.jpg).

export const EASY_IMPORT_TEMPLATE_FILENAME = "قالب-استيراد-المنتجات.csv";

export const EASY_IMPORT_TEMPLATE = [
  "الكود,اسم المنتج,السعر,الخصم %,التصنيف,الألوان,المقاسات,المخزون,الوصف",
  'TS-BLK,تيشيرت قطن,450,10,تيشيرتات,"أسود، أبيض","M، L، XL",20,تيشيرت قطن 100% خامة مريحة للبس اليومي',
  'HD-GRY,هودي شتوي,850,,هوديز,رمادي,"L، XL، XXL","L:10، XL:8، XXL:5",هودي تقيل ببطانة فرو من جوه',
  "PN-BLU,بنطلون جينز,700,15,بناطيل,أزرق,\"32، 34، 36\",15,جينز سليم فيت خامة مطاطية",
].join("\n");
