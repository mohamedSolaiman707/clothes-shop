// Perf phase 4: normalize shop params so equivalent URLs share one
// cache entry and junk params cannot fragment/bloat the cache.
export const SHOP_PARAM_KEYS=["q","sort","age","gender","rating","price","size","brand","page"] as const;
export type ShopParams=Record<string,string>;
export function normalizeShopParams(input:Record<string,string|string[]|undefined>):ShopParams{
 const out:ShopParams={};
 for(const k of SHOP_PARAM_KEYS){const v=input[k]; if(typeof v!=="string")continue; const t=v.trim().replace(/\s+/g," "); if(!t)continue;
  if(k==="q")out[k]=t.slice(0,80);
  else if(k==="page"){const n=Math.floor(Number(t)); if(n>1)out[k]=String(Math.min(n,1000));}
  else if(k==="price"||k==="rating"){const n=Number(t); if(Number.isFinite(n)&&n>0)out[k]=String(Math.round(n*100)/100);}
  else out[k]=t.slice(0,40);}
 return out;}
export const shopCacheKey=(p:ShopParams,theme:string)=>theme+"|"+SHOP_PARAM_KEYS.map(k=>k+"="+(p[k]??"")).join("&");
export function paginate<T>(items:T[],page:number,limit:number){const total=items.length;const pages=Math.max(1,Math.ceil(total/limit));const current=Math.min(Math.max(1,page),pages);return{items:items.slice((current-1)*limit,current*limit),total,pages,page:current,limit};}
