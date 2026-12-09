// Phase 4: the downloadable CSV template for bulk product import
// (POST /api/products/import). One row per (color x size) variant
// combination; rows that share product_name + category are grouped into
// a single product, and the product-level fields (price, discount,
// description) are read from the group's first row — repeat them
// identically on every row of the product, as the samples do.
//
// The sample rows target a category named «تيشيرتات» with sizes M and L
// (sizes must already exist for the category — create them first from
// the admin Sizes page). Image cells accept store-bucket URLs or
// S3 paths starting with "/".

export const CSV_TEMPLATE_FILENAME = "products-import-template.csv";

export const CSV_TEMPLATE = [
  "product_name,price,discount,description,category,color,size,stock,variant_price,sku,image_urls",
  'تيشيرت قطن أسود,450,10,تيشيرت قطن 100% خامة مريحة,تيشيرتات,أسود,M,20,,TS-BLK-M,"/products/sample-black-1.jpg,/products/sample-black-2.jpg"',
  "تيشيرت قطن أسود,450,10,تيشيرت قطن 100% خامة مريحة,تيشيرتات,أسود,L,15,470,TS-BLK-L,/products/sample-black-1.jpg",
  "تيشيرت قطن أسود,450,10,تيشيرت قطن 100% خامة مريحة,تيشيرتات,أبيض,M,12,,TS-WHT-M,/products/sample-white-1.jpg",
].join("\n");
