// Free scheduled export: npm run backup:export -- ./backups
// Uses DATABASE_URL from environment/.env via Prisma. Writes gzipped JSON + SHA256 manifest.
// Schedule daily in GitHub Actions/cron and upload artifact to private storage; never commit backups (contains customer PII).
import {PrismaClient} from "@prisma/client"; import {createHash} from "crypto"; import {mkdirSync,writeFileSync} from "fs"; import {join} from "path"; import {gzipSync} from "zlib";
const prisma=new PrismaClient(); const outDir=process.argv[2]||"backups"; mkdirSync(outDir,{recursive:true});
const models=["product","productVariant","category","size","order","orderItem","shippingRate","storeSetting","coupon","review","question","billboard","savedCart","stockAlert","exchangeRequest"];
const data={exportedAt:new Date().toISOString(),models:{}};
for(const name of models){const delegate=prisma[name]; if(!delegate?.findMany){data.models[name]={skipped:true};continue;} let skip=0;const rows=[];while(true){const page=await delegate.findMany({skip,take:500});rows.push(...page);if(page.length<500)break;skip+=500;}data.models[name]={count:rows.length,rows};}
await prisma.$disconnect();
const json=JSON.stringify(data);const gz=gzipSync(json);const stamp=data.exportedAt.replace(/[:.]/g,"-");const file=join(outDir,`zoma-backup-${stamp}.json.gz`);writeFileSync(file,gz);
const manifest={file,exportedAt:data.exportedAt,sha256:createHash("sha256").update(gz).digest("hex"),counts:Object.fromEntries(Object.entries(data.models).map(([k,v])=>[k,v.count??0]))};
writeFileSync(join(outDir,`zoma-backup-${stamp}.manifest.json`),JSON.stringify(manifest,null,2));console.log(JSON.stringify(manifest,null,2));
