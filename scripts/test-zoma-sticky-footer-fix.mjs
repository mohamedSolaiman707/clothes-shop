import fs from 'fs'; let p=0,f=0; const t=(n,c)=>c?p++:(f++,console.log('FAIL',n));
const info=fs.readFileSync('components/gallery/info.tsx','utf8'), foot=fs.readFileSync('components/footer.tsx','utf8');
t('footer marker',foot.includes('data-site-footer'));
t('observer',info.includes('querySelector("[data-site-footer]")')&&info.includes('setFooterVisible(entry.isIntersecting)'));
t('hide both variants',(info.match(/visible=\{ctaPassed && !footerVisible\}/g)||[]).length===2);
t('above bottom nav',info.includes('fixed bottom-14'));
t('slide out',info.includes('invisible translate-y-full pointer-events-none'));
console.log(`zoma-sticky-footer-fix: ${p}/${p+f}`); if(f)process.exit(1);
