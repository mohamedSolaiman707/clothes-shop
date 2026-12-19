import {unstable_cache} from "next/cache";
import filteredData from "@/app/utils/filteredData";
import {getAllProductsServer} from "@/lib/server-data";
import {CATALOG_CACHE_TAG} from "@/lib/revalidate-catalog";
import {toCardProducts,SHOP_PAGE_LIMIT} from "@/lib/card-product";
import {smartSearch} from "@/lib/smart-search";
import {realCategorySuggestions} from "@/lib/hardening";
import {detectGenderSearchTerm,isKidsLikeTheme,type StoreTheme} from "@/lib/kids-theme";
import {normalizeShopParams,paginate,shopCacheKey,type ShopParams} from "@/lib/shop-query";
// Cached filtered shop result: common filters (age/gender/sort/search)
// computed once per normalized key, invalidated instantly by the
// catalog tag on admin/stock/review edits; 60s safety TTL.
async function compute(key:string){
 const [theme,...rest]=key.split("|"); const params:ShopParams={};
 for(const part of rest.join("|").split("&")){const i=part.indexOf("=");const k=part.slice(0,i),v=part.slice(i+1);if(v)params[k]=v;}
 const data=await getAllProductsServer();
 const filtered=filteredData(params,data??[],{theme:theme as StoreTheme});
 const page=paginate(filtered,Number(params.page??1),SHOP_PAGE_LIMIT);
 const query=params.q??""; const detected=isKidsLikeTheme(theme as StoreTheme)&&query?detectGenderSearchTerm(query):null;
 const smartQuery=detected?.gender?detected.rest:query;
 const smart=smartQuery?smartSearch(data,smartQuery):null;
 return{cards:toCardProducts(page.items),total:page.total,pages:page.pages,page:page.page,
  suggestions:realCategorySuggestions(data??[]),
  detectedGender:detected?.gender??null,detectedRest:detected?.rest??"",
  concepts:(smart?.intent.concepts??[]).map(c=>({id:c.id,label:c.label})),
  correction:smart?.intent.correction??null,relaxed:!!smart?.relaxed};}
const cached=unstable_cache(compute,["shop-filtered"],{revalidate:60,tags:[CATALOG_CACHE_TAG]});
export async function getShopFilteredServer(raw:Record<string,string|string[]|undefined>,theme:StoreTheme){
 const params=normalizeShopParams(raw); return{params,result:await cached(shopCacheKey(params,theme))};}
