'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const {one,randomIndex,roster,parseList,fingerprint,token,parseTicket,verifyNumber,restore}=WishCore;
 const base='https://kayshen-x.github.io/wish-relay/';
 const inMemory=new Map();
 let batch=null, ticket=null, result=null, busy=false, state='entry', turn=0;
 const numbers=$('gutter').appendChild(document.createElement('div'));
 const lowMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const mask=(id,flag)=>{$(id).hidden=!flag};
 const txt=(id,value)=>{$(id).textContent=value};
 const message=(id,value='',bad=false)=>{
   const node=$(id);node.textContent=value;node.classList.toggle('bad',bad);node.hidden=!value;
 };
 const announce=(value='',bad=false)=>message('stageNote',value,bad);
 const ctrl=['people','past','round','decrease','increase','import','exclude','lock'];
 function disable(lock){
   for(const id of ctrl)$(id).disabled=lock;
   if(!lock)stepper();
 }
 function stepper(){
   const n=$('round').valueAsNumber;
   $('decrease').disabled=n<=1;
   $('increase').disabled=n>=9999;
   $('round').style.width=Math.max(1.6,$('round').value.length*.79+.64)+'em';
 }
 function lineNumbers(){
   const area=$('people'), h=parseFloat(getComputedStyle(area).lineHeight);
   if (!Number.isFinite(h)||!h) return;
   const first=Math.floor(area.scrollTop/h);
   numbers.style.transform='translateY('+(-(area.scrollTop%h))+'px)';
   numbers.textContent=Array.from({length:6},(_,i)=>String(first+i+1).padStart(2,'0')).join('\n');
   numbers.style.fontSize=first>=9997?'.56em':first>=997?'.68em':first>=97?'.82em':'1em';
 }
 numbers.style.whiteSpace='pre';
 $('people').addEventListener('scroll',lineNumbers,{passive:true});
 window.addEventListener('resize',lineNumbers,{passive:true});
 function readForm(){
   return roster($('people').value,$('exclude').checked?$('past').value:'',$('round').valueAsNumber);
 }
 function refresh(){
   lineNumbers();stepper();
   mask('extra',$('exclude').checked);
   let count=0,note='',bad=false;
   try{
     const p=readForm();count=p.pool.length;
     const a=[];
     if(p.dupes)a.push('已合并 '+p.dupes+' 个重复账号');
     if(p.skipped)a.push('已排除 '+p.skipped+' 人');
     note=a.join('，');
   }catch(e){note=e.message;bad=true}
   txt('total',bad?'—':count);
   document.querySelector('.tools').classList.toggle('many',count>999);
   message('entryNote',note,bad);
 }
 for (const id of ['people','past','round','exclude'])$(id).addEventListener('input',refresh);
 for (const [id,v] of [['decrease',-1],['increase',1]])$(id).onclick=()=>{
   $('round').value=Math.min(9999,Math.max(1,Math.trunc($('round').valueAsNumber||1)+v));refresh();
 };
 function getSaved(id,n){
   if(inMemory.has(id))return inMemory.get(id);
   try{
     const a=Number(localStorage.getItem('wish:'+id));
     if(Number.isInteger(a)&&a>0&&a<=n)return a;
   }catch{}
   return null;
 }
 function keep(id,i){
   inMemory.set(id,i);
   try{localStorage.setItem('wish:'+id,String(i));return localStorage.getItem('wish:'+id)===String(i)}catch{return false}
 }
 function download(name,blob){
   const url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),20000);
 }
 function setupStep(view,title,action,safety){
   state=view;announce();
   mask('entry',false);mask('stage',true);
   for(const k of ['host','anonymous','result','badTicket'])mask(k,view===k);
   mask('action',!!action);txt('actionText',action||'');$('action').disabled=false;
   txt('stageTitle',title);txt('safetyText',safety);
   txt('meta',ticket?'第 '+ticket.round+' 棒　共 '+ticket.n+' 人':'请检查读者链接');
   $('stageTitle').focus({preventScroll:true});
   const b=$('station').getBoundingClientRect();
   if(b.top<0||b.top>innerHeight*.63)$('station').scrollIntoView({block:'start',behavior:'instant'});
 }
 function openRound(p,saved=null){
   const fresh=parseTicket(token(p));
   const previous=getSaved(fresh.id,fresh.n);
   if(previous&&saved&&previous!==saved)throw Error('本机与备份记录不一致，请核对首次录屏。');
   turn++;batch=p;result=null;ticket=fresh;
   $('members').open=false;$('anonymousURL').hidden=true;$('anonymousURL').value='';$('receiptIn').value='';
   txt('roster',p.pool.map((a,i)=>one(i+1)+'   '+a).join('\n'));txt('seal',ticket.id);
   mask('first',p.round===1);mask('next',p.round>1);mask('revise',true);
   setupStep('host','名单已锁定',p.round===1?'抽出第一位':'核对读者回执','名单只在本机处理');
   if(previous||saved){showResult(previous||saved,false);announce('已恢复本轮记录。请核对保存的备份。')}
 }
 $('lock').onclick=async()=>{
   try{
     const r=readForm();
     if(!r.pool.length){$('people').focus();throw Error(r.all.length?'这些账号已全部排除，请检查名单。':'先在信纸上填入至少一个有效账号。')}
     disable(true);r.sha=await fingerprint(r);openRound(r);
   }catch(e){message('entryNote',e.message,true)}finally{disable(false)}
 };
 function downloadBackup(){
   if(!batch)return;
   const pack={format:'WISH27.1',round:batch.round,all:batch.all,prior:batch.prior,sha:batch.sha,index:result};
   download('仅自己留存-第'+one(pack.round)+'棒-'+(result?'含结果':'抽前')+'.json',new Blob([JSON.stringify(pack,null,2)],{type:'application/json'}));
   announce('备份含有账号，请自己保存。分享给读者时只发匿名链接或匿名页。');
 }
 $('save').onclick=downloadBackup;
 function resetForm(next){
   if(!batch||busy)return;
   const prior=batch.prior.slice();
   if(next){if(!result||batch.round===9999)return;prior.push(batch.pool[result-1])}
   $('round').value=batch.round+(next?1:0);
   if(next||batch.restored){
     $('people').value=batch.all.join('\n');$('past').value=prior.join('\n');$('exclude').checked=prior.length>0;
   }
   $('receiptIn').value='';txt('roster','');txt('handle','');txt('receipt','');txt('drawNo','');
   $('people').scrollTop=0;turn++;result=null;ticket=null;batch=null;state='entry';
   mask('stage',false);mask('entry',true);refresh();
   $('station').scrollIntoView({block:'nearest'});
   if(next)message('entryNote','已排除上一棒。补充本轮新留言后再锁定名单。');
 }
 $('revise').onclick=()=>resetForm(false);
 $('import').onclick=()=>$('upload').click();
 $('upload').onchange=async()=>{
   const f=$('upload').files[0];if(!f)return;
   try{
     disable(true);
     if(f.size>10500000)throw Error('文件过大，请控制在 10 MB 以内。');
     const data=(await f.text()).replace(/^\uFEFF/,'').trim();
     if(!data)throw Error('文件没有内容。');
     if(/\.json$/i.test(f.name)){
       const obj=JSON.parse(data), p=await restore(obj);
       if(($('people').value||$('past').value)&&!confirm('恢复备份会替换当前未锁定的名单，继续吗？'))return;
       p.restored=true;openRound(p,obj.index)
     }else{
       const parsed=parseList(data);
       if(parsed.bad.length)throw Error('文件中第 '+parsed.bad.slice(0,7).join('、')+' 行无效，请用每行一个账号或 X 评论链接的 TXT。');
       const combined=[$('people').value.trim(),data].filter(Boolean).join('\n');
       const checked=roster(combined,'',1);
       $('people').value=combined;refresh();
       if(!$('entryNote').textContent)message('entryNote','已追加 '+parsed.list.length+' 行，合并后共 '+checked.all.length+' 个账号。')
     }
   }catch(e){message('entryNote',e instanceof SyntaxError?'JSON 格式损坏，请重新选择名单备份。':e.message,true)}
   finally{$('upload').value='';disable(false)}
 };
 async function copy(value,ok,fallback){
   try{await navigator.clipboard.writeText(value);announce(ok)}
   catch{
     $('anonymousURL').hidden=false;$('anonymousURL').value=value;$('anonymousURL').focus();$('anonymousURL').select();
     announce(fallback||'请手动复制已选中的文本。',true)
   }
 }
 function guestAddress(){
   const current=location.protocol==='https:'||location.hostname==='127.0.0.1'||location.hostname==='localhost';
   const page=current?location.origin+location.pathname.replace(/index\.html$/,''):base;
   return page+'#draw='+ticket.id;
 }
 $('share').onclick=()=>copy(guestAddress(),'匿名链接已复制。只交给上一棒的读者。');
 $('readerDownload').onclick=()=>{
   const p=ticket;
   const html=readerTemplate.replaceAll('__ROUND__',String(p.round)).replaceAll('__N__',String(p.n)).replaceAll('__TOKEN__',p.id);
   download('心愿邮局-第'+one(p.round)+'棒-读者抽签.html',new Blob([html],{type:'text/html;charset=UTF-8'}));
   announce('已生成匿名抽签页，里面不包含许愿人的账号。')
 };
 function confetti(){
   if(lowMotion())return;
   const colors=['#c22818','#183b6b','#df9429','#e85229','#efb951'];
   for(let i=0;i<32;i++){
     const piece=document.createElement('i');piece.className='paperFlake';piece.setAttribute('aria-hidden','true');
     piece.style.cssText='--x:'+Math.random()*100+'vw;--c:'+colors[i%5]+';--dx:'+(Math.random()*150-75)+'px;--dur:'+(1.2+Math.random()*1.7)+'s';
     document.body.appendChild(piece);setTimeout(()=>piece.remove(),3500)
   }
 }
 function showResult(i,celebrate=true){
   if(result!==null&&i!==result)return;
   if(!ticket||!Number.isInteger(i)||i<1||i>ticket.n)return;
   result=i;
   const isHost=!!batch,saved=keep(ticket.id,i);
   $('members').open=false;
   txt('drawNo',one(i));txt('receipt',ticket.id+'-'+one(i));txt('handle',isHost?batch.pool[i-1]:'');
   mask('handle',isHost);
   txt('outcome',isHost?'先确认心愿和素材授权，圆梦后再交出下一棒。':'把回执和首次抽号的录屏发回主理人，对方会按名单查找。');
   setupStep('result',isHost?'本棒的许愿人':'接力棒传出了',isHost?'已圆梦，交下一棒':'复制回执',isHost?'名单和结果请自己留存':'匿名回执不含许愿人的账号');
   mask('host',isHost);mask('first',false);mask('next',false);mask('revise',false);
   if(isHost){$('result').after($('host'));if(ticket.round===9999)$('action').disabled=true}
   if(!saved)announce('当前浏览器无法记住本轮结果，请先截图或保存备份。',true);
   $('result').classList.toggle('appear',celebrate);
   if(celebrate)confetti();
 }
 async function startDraw(){
   const prev=getSaved(ticket.id,ticket.n);if(prev){showResult(prev,false);return}
   const previousTurn=turn;
   const n=randomIndex(ticket.n);
   busy=true;$('action').disabled=true;$('revise').disabled=true;
   // Persist before the reveal; a reload should not silently draw another number.
   const saved=keep(ticket.id,n);
   document.querySelector('.letter').classList.add('busy');txt('actionText','正在抽取…');
   if(!lowMotion())await new Promise(r=>setTimeout(r,790));
   document.querySelector('.letter').classList.remove('busy');busy=false;$('action').disabled=false;$('revise').disabled=false;
   if(previousTurn===turn){showResult(n);if(!saved)announce('请马上留存本轮结果。',true)}
 }
 $('action').onclick=async()=>{
   if(busy||!ticket)return;
   try{
     if(state==='host'&&batch.round>1){
       const n=verifyNumber(ticket.id,$('receiptIn').value.trim());
       const had=getSaved(ticket.id,ticket.n);
       if(had&&had!==n)throw Error('本机已有不同的结果，请核对首次录屏。');
       showResult(n);
     }else if(state==='host'||state==='anonymous')await startDraw();
     else if(state==='result'&&batch)$('confirmNext').showModal();
     else if(state==='result'){
       const v=$('receipt').textContent;
       try{await navigator.clipboard.writeText(v);announce('回执已复制。请一并留存录屏。')}
       catch{const range=document.createRange();range.selectNodeContents($('receipt'));const s=window.getSelection();s.removeAllRanges();s.addRange(range);announce('回执已选中，请手动复制。')}
     }
   }catch(e){announce(e.message,true)}
 };
 $('cancelNext').onclick=()=>$('confirmNext').close();
 $('continue').onclick=()=>{$('confirmNext').close();resetForm(true)};
 $('instructions').onclick=()=>$('guide').showModal();
 $('close').onclick=()=>$('guide').close();
 for(const dia of document.querySelectorAll('dialog'))dia.addEventListener('click',e=>{if(e.target===dia)dia.close()});
 $('saveCard').onclick=async()=>{
   const t=ticket,n=result;if(!t||!n)return;
   try{
     const sheet=document.createElement('canvas');sheet.width=1080;sheet.height=1350;
     const ctx=sheet.getContext('2d');const mark=document.querySelector('.wordmark'),hero=document.querySelector('.hero');
     await Promise.all([mark.decode(),hero.decode()]);
     ctx.fillStyle='#fff4e3';ctx.fillRect(0,0,1080,1350);
     function stripes(y){for(let i=-1;i<25;i++){
       ctx.fillStyle=i%2?'#be271b':'#284a76';ctx.beginPath();ctx.moveTo(i*48,y+20);ctx.lineTo(i*48+19,y);ctx.lineTo(i*48+47,y);ctx.lineTo(i*48+28,y+20);ctx.fill()}}
     stripes(0);stripes(1330);
     ctx.drawImage(mark,155,47,770,770/3);
     ctx.drawImage(hero,224,315,632,474);
     ctx.textAlign='center';ctx.textBaseline='middle';
     function type(s,y,fs,color,weight=800){ctx.font=weight+' '+fs+'px "PingFang SC","Microsoft Yahei",sans-serif';ctx.fillStyle=color;ctx.fillText(s,540,y,940)}
     type('第 '+t.round+' 棒    /    '+t.n+' 位许愿人',860,41,'#28201e');
     type('第 '+one(n)+' 号',1012,132,'#b52115',900);
     type(t.id+'-'+one(n),1140,38,'#1c2d4d',650);
     ctx.setLineDash([12,10]);ctx.strokeStyle='#c08754';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(58,1201);ctx.lineTo(1022,1201);ctx.stroke();
     type('心愿邮局     @kayshen_xu',1260,36,'#47382f',650);
     const image=await new Promise(r=>sheet.toBlob(r,'image/png'));if(!image)throw Error();
     download('心愿接力-'+t.id+'-'+one(n)+'.png',image);announce('匿名签卡已生成，不含账号名单。');
   }catch{announce('当前环境无法保存图片，可以直接截屏留存编号和回执。',true)}
 };
 function route(){
   ++turn;result=null;batch=null;ticket=null;
   if(!location.hash||location.hash==='#'){
     state='entry';mask('stage',false);mask('entry',true);refresh();return
   }
   try{
     if(!location.hash.startsWith('#draw='))throw Error();
     ticket=parseTicket(location.hash.slice(6));
   }catch{
     setupStep('badTicket','找不到来信',null,'请核对链接');return
   }
   const seen=getSaved(ticket.id,ticket.n);
   if(seen){showResult(seen,false);announce('已恢复这台设备的抽号结果。');return}
   setupStep('anonymous','下一位，你来抽','抽出下一位','只抽编号，不显示其他人的信息');
   txt('guestIntro','这次有 '+ticket.n+' 位许愿人等着接棒。');txt('guestSeal',ticket.id);
 }
 window.addEventListener('hashchange',route);
 route();
})();
