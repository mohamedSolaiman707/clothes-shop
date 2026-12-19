"use client";
import {useEffect} from "react";
// Perf phase 4: lightweight Web Vitals, no third party. Reports only
// if NEXT_PUBLIC_VITALS_ENDPOINT is set (sendBeacon); otherwise a
// debug console line in development. ~1KB, idle-loaded by layout.
export function WebVitals(){useEffect(()=>{let cls=0,lcp=0,inp=0;
 const send=()=>{const body=JSON.stringify({path:location.pathname,lcp:Math.round(lcp),cls:+cls.toFixed(3),inp:Math.round(inp)});
  const ep=process.env.NEXT_PUBLIC_VITALS_ENDPOINT;
  if(ep&&navigator.sendBeacon)navigator.sendBeacon(ep,body);
  else if(process.env.NODE_ENV==="development")console.debug("[vitals]",body);};
 const obs=(type:string,fn:(e:any)=>void)=>{try{new PerformanceObserver(l=>l.getEntries().forEach(fn)).observe({type,buffered:true}as any);}catch{}};
 obs("largest-contentful-paint",e=>{lcp=e.startTime;});
 obs("layout-shift",e=>{if(!e.hadRecentInput)cls+=e.value;});
 obs("event",e=>{if(e.duration>inp)inp=e.duration;});
 const onHide=()=>{if(document.visibilityState==="hidden")send();};
 document.addEventListener("visibilitychange",onHide);
 return()=>document.removeEventListener("visibilitychange",onHide);},[]);return null;}
