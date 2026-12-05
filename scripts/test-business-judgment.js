'use strict';
const assert=require('node:assert/strict');
const {validateBusiness}=require('./validate-business-judgment');
const {collection,allowed}=require('./promote-publication');
const data=require('../business-judgment.json');
function errors(x){const errors=[];validateBusiness(x,e=>errors.push(e));return errors;}
assert.deepEqual(errors(data),[]);
assert.equal(collection('business/publish-issue-002'),'business_judgment');
assert.throws(()=>collection('business/publish-nested/path'));
assert.equal(allowed('business-judgment.json','business_judgment'),true);
for (const f of ['service-worker.js','business-article.html','consumer-radar.json']) assert.equal(allowed(f,'business_judgment'),false);
const first=data.items[0];
assert.ok(errors({...data,items:[...data.items,first]}).length);
assert.ok(errors({...data,items:[{...first,date:'2026-02-30'}]}).length);
assert.ok(errors({...data,items:[{...first,blocks:[{type:'heading',runs:[{text:'Header'}]}]}]}).length);
assert.ok(errors({...data,items:[{...first,blocks:[...first.blocks,{type:'paragraph',runs:[{text:'unsafe',href:'javascript:alert(1)'}]}]}]}).length);
console.log('Business Judgment schema and publication isolation tests passed.');
