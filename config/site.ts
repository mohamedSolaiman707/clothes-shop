import { STORE_NAME, STORE_DESCRIPTION } from "@/lib/brand";

// Design phase: the site identity now comes from lib/brand.ts — rename
// the store there and it updates here too.
export const siteConfig = {
  name: STORE_NAME,
  description: STORE_DESCRIPTION,
};
