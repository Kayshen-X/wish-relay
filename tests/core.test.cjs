const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {randomIndex,parseList,roster,fingerprint,token,parseTicket,verifyNumber,restore,one}=require('../core.js');
const fake='@demo_a17\n@Demo_A17\nhttps://x.com/demo_b17/status/8123456789\n@demo_c17\n@demo_d17';
const sample=()=>roster(fake,'@DEMO_d17',1);
test('handles and comment links normalize to the same entry',()=>{
 const r=sample();
 assert.deepEqual(r.pool,['@demo_a17','@demo_b17','@demo_c17']);
 assert.deepEqual([r.dupes,r.skipped],[1,1]);
 assert.deepEqual(parseList('https://twitter.com/test_1/status/8765?s=18\r\n＠Test_2\rabc').list,['@test_1','@test_2','@abc']);
});
test('bad input cannot silently shrink a pool',()=>{
 for(const a of ['@bad id','https://x.com.evil.example/demo/status/99','https://x.com/i/status/1122','@abcdefghijklmnop', 'data:text/html,hi','<b>hi</b>'])assert.throws(()=>roster(a,'',1));
 for(const n of [0,1.1,10000,NaN])assert.throws(()=>roster(fake,'',n));
 assert.equal(roster('Test','@TEST',1).pool.length,0);
 assert.throws(()=>roster(fake,'abc @test',1));
});
test('legacy lists can be restored and frozen deterministically',async()=>{
 const p=sample();p.sha=await fingerprint(p);
 assert.equal(token(p),'W27-1-3-6818b0aa63f4');
 const backup={format:'WISH27.1',index:2,round:1,all:p.all,prior:p.prior,sha:p.sha};
 assert.deepEqual((await restore(backup)).pool,p.pool);
 for(const wrong of [{all:['@other']},{all:['@a\n@b']},{index:9},{round:0},{sha:0}])await assert.rejects(restore({...backup,...wrong}));
 assert.equal(await fingerprint(roster('@Demo_C17\n@Demo_A17\n@Demo_B17','',1)),p.sha);
 assert.notEqual(await fingerprint({...p,round:2}),p.sha);
});
test('no account data included in ticket',async()=>{
 const p=sample();p.sha=await fingerprint(p);const t=token(p);
 assert.equal(parseTicket(t).n,3);
 assert.equal(verifyNumber(t,t+'-002'),2);
 for(const x of ['000','004','1e2','-1','1.5','2 3',''])assert.throws(()=>verifyNumber(t,t+'-'+x));
 for(const x of ['W27-1-0-123456789abc','W27-01-4-123456789abc','W27-1-100001-123456789abc','W27-2-2-<script>','bad',t+'+'])assert.throws(()=>parseTicket(x));
 assert.throws(()=>verifyNumber(t,'W27-3-3-123456789abc-002'));
 assert.equal(one(100000),'100000');
});
test('sampling boundary, out-of-range and rejected tail',()=>{
 for(const n of [0,0.3,100001,NaN])assert.throws(()=>randomIndex(n));
 assert.equal(randomIndex(1),1);
 const seq=[4294967295,5];assert.equal(randomIndex(3,b=>b[0]=seq.shift()),3);assert.equal(seq.length,0);
 for(const n of [2,3,7,10,100,1000,100000])for(let i=0;i<200;i++){const value=randomIndex(n);assert.ok(value>=1&&value<=n)}
});
test('offline reader template is independently executable and anonymous',async()=>{
 const p=sample();p.sha=await fingerprint(p);
 const source=fs.readFileSync(path.join(__dirname,'../reader-file.js'),'utf8');
 const file=vm.runInNewContext(source+'\nreaderTemplate;').replaceAll('__ROUND__','1').replaceAll('__N__','3').replaceAll('__TOKEN__',token(p));
 assert.ok(!file.includes('@demo_'));assert.ok(!file.includes('__TOKEN__'));
 assert.ok(!/XMLHttpRequest|fetch\(|<script[^>]+src=/.test(file));
 new vm.Script(file.split('<script>').pop().split('</script>')[0]);
});
