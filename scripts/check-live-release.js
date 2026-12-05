#!/usr/bin/env node
'use strict';
const base=(process.env.RADAR_BASE_URL||'https://zixinliao21-web.github.io/-ai-industry-radar/').replace(/\/?$/,'/');
const commitFlag=process.argv.indexOf('--commit');
const expectedCommit=commitFlag===-1?null:process.argv[commitFlag+1];
const engineeringReport=process.env.ENGINEERING_HEALTH_REPORT;
const failures=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function get(path,kind,attempts){kind=kind||'text';attempts=attempts||5;const url=new URL(path,base).href;let lastError=null;for(let i=0;i<attempts;i++){try{const res=await fetch(url,{cache:'no-store',headers:{'cache-control':'no-cache'}});if(!res.ok)throw new Error('HTTP '+res.status);return kind==='json'?await res.json():await res.text()}catch(e){lastError=e;if(i<attempts-1)await sleep(4000*(i+1))}}failures.push(path+': '+(lastError?lastError.message:'unavailable'));return null}
(async()=>{for(const page of['','article.html','consumer-radar.html','consumer-article.html','deep-read.html','deep-read-article.html','agent-engineering.html','engineering-article.html','business-judgment.html','business-article.html']){const html=await get(page,'text');if(html!=null&&!/<html[\s>]/i.test(html))failures.push((page||'/')+': response is not HTML')}
const values=await Promise.all([get('release-status.json','json'),get('news-index.json','json'),get('consumer-radar.json','json'),get('deep-read-index.json','json'),get('engineering-index.json','json')]);
const release=values[0],industry=values[1],consumer=values[2],deep=values[3];
if(release){if(release.status!=='healthy'||!release.validation||release.validation.passed!==true)failures.push('release-status.json: production release is not healthy/validated');if(!release.last_release||!release.last_release.commit)failures.push('release-status.json: missing validated commit');if(expectedCommit&&(!release.last_release||release.last_release.commit!==expectedCommit))failures.push('release-status.json: expected commit '+expectedCommit+', live commit '+((release.last_release&&release.last_release.commit)||'missing'))}
if(release&&industry&&release.collections&&release.collections.industry&&release.collections.industry.item_count!==industry.item_count)failures.push('live Industry count mismatch: release '+release.collections.industry.item_count+', manifest '+industry.item_count);
if(release&&consumer&&release.collections&&release.collections.consumer&&release.collections.consumer.item_count!==(consumer.items||[]).length)failures.push('live Consumer count mismatch');
if(release&&deep&&release.collections&&release.collections.deep_read&&release.collections.deep_read.item_count!==deep.item_count)failures.push('live Deep Read count mismatch');


if(release){const engineering=values[4];if(!release.collections||!release.collections.agent_engineering)failures.push('missing Agent Engineering release status');else {if(engineering&&(engineering.collection!=='agent_engineering'||engineering.schema_version!=='1.0'||engineering.storage!=='segmented_index'||!Array.isArray(engineering.segments)||!Number.isInteger(engineering.item_count)||engineering.item_count<0))failures.push('live Agent Engineering collection mismatch');if(engineering&&engineering.item_count!==release.collections.agent_engineering.item_count)failures.push('live Agent Engineering count mismatch')}}
const businessRaw=await get('business-judgment.json','text');
if (businessRaw !== null) {
  let business;
  try {business=JSON.parse(businessRaw)} catch {failures.push('invalid live Business Judgment JSON')}
  if(business){
    const counts=require('./validate-business-judgment').validateBusiness(business,error=>failures.push('live Business Judgment: '+error));
    if(release?.collections?.business_judgment?.item_count!==counts.count)
      failures.push('live Business Judgment count mismatch');
    if(expectedCommit){
      const fs=require('node:fs');
      const path=require('node:path');
      for(const [name,raw] of [['business-judgment.json',businessRaw],
        ...await Promise.all(['business-judgment.html','business-article.html','assets/business-judgment.js','assets/business-judgment.css','assets/radar-archive-shell.css','assets/radar-article-shell.css','assets/continue-reading.js'].map(async name => [name,await get(name,'text')]))]){
        const expected=fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
        if(raw!==expected)failures.push('live Business Judgment bytes differ: '+name);
      }
    }
    console.log('Business Judgment: '+counts.count+' items; latest ID '+(Array.isArray(business.items)?business.items.at(-1)?.id:'unknown'));
  }
}
if(commitFlag!==-1||engineeringReport){
  const {runEngineeringCheck}=require('./check-engineering-live');
  const report=await runEngineeringCheck({base,expectedSha:commitFlag===-1?undefined:(expectedCommit||''),reportPath:engineeringReport});
  if(report.status!=='SUCCESS')failures.push('Agent Engineering verification: '+report.status);
}
if(failures.length){console.error('VELNAR live-site check failed:');failures.forEach(x=>console.error('- '+x));process.exit(1)}
console.log('VELNAR live-site check passed.');if(release&&release.last_release)console.log('Live validated commit: '+release.last_release.commit)})().catch(error=>{console.error('VELNAR live-site check failed:',error.message);process.exitCode=1});
