/* Wish Relay. No network access. The canonical roster is compatible with the original local tool. */
'use strict';
const WishCore = (() => {
  const max = 100000;
  function one(n) { return String(n).padStart(3, '0'); }

  // Draw uniform integers by rejecting the short remainder at the upper end.
  function randomIndex(n, fill = a => globalThis.crypto.getRandomValues(a)) {
    if (!Number.isSafeInteger(n) || n < 1 || n > max) throw Error('无效的名单人数。');
    const limit = 4294967296 - (4294967296 % n);
    const slot = new Uint32Array(1);
    do { fill(slot); } while (slot[0] >= limit);
    return slot[0] % n + 1;
  }
  function parseList(raw) {
    const list = [], bad = [];
    for (const [i, input] of raw.split(/\r\n?|\n/).entries()) {
      const s = input.trim();
      if (!s) continue;
      const direct = s.match(/^(?:@|＠)?([a-z0-9_]{1,15})$/i);
      const link = s.match(/^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/([a-z0-9_]{1,15})\/status\/\d+\/?(?:[?#][^\s]*)?$/i);
      const hit = direct || link;
      if (!hit || (link && link[1].toLowerCase() === 'i')) { bad.push(i + 1); continue; }
      list.push('@' + hit[1].toLowerCase());
    }
    return {list,bad};
  }
  function roster(names, exclusions, round) {
    const a = parseList(names), b = parseList(exclusions);
    const notes = [];
    if (a.bad.length) notes.push('请检查名单第 '+a.bad.slice(0,8).join('、')+' 行');
    if (b.bad.length) notes.push('请检查排除区第 '+b.bad.slice(0,8).join('、')+' 行');
    if (notes.length) throw Error(notes.join('，')+'。每行只放一个账号或含账号的 X 评论链接。');
    if (!Number.isInteger(round) || round < 1 || round > 9999) throw Error('棒次须为 1 至 9999 的整数。');
    const all = [...new Set(a.list)].sort();
    const seen = new Set(b.list), pool = all.filter(s => !seen.has(s));
    if (all.length > max || seen.size > max) throw Error('名单过长，请缩减到 10 万人以内。');
    return {round, all, pool, prior:[...seen].sort(), dupes:a.list.length-all.length, skipped:all.length-pool.length};
  }
  async function fingerprint(p) {
    if (!globalThis.crypto?.subtle) throw Error('请在支持 Web Crypto 的浏览器中使用 HTTPS 网址或直接打开本地文件。');
    const str = ['wish-relay-2027',p.round,...p.pool].join('\n');
    const bytes = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(str)));
    return Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  }
  function token(p) {return 'W27-'+p.round+'-'+p.pool.length+'-'+p.sha.slice(0,12);}
  function parseTicket(str) {
    const m=/^W27-([1-9]\d{0,3})-([1-9]\d{0,5})-([0-9a-f]{12})$/.exec(str);
    if (!m || +m[2] > max || m[0]!==str) throw Error('链接无效或不完整。');
    return {id:str,round:+m[1],n:+m[2]};
  }
  function verifyNumber(id, receipt) {
    const ticket = parseTicket(id);
    const digits = receipt.slice(id.length + 1);
    if (!receipt.startsWith(id+'-') || !/^\d{1,6}$/.test(digits)) throw Error('回执与本轮名单不符，请检查棒次及名单标识。');
    const v=Number(digits);
    if (!Number.isInteger(v)||v<1||v>ticket.n) throw Error('编号超出本轮范围。');
    return v;
  }
  async function restore(obj) {
    const accounts = a => Array.isArray(a) && a.length<=max && a.every(s => typeof s==='string' && /^@[a-zA-Z0-9_]{1,15}$/.test(s));
    if (!obj || obj.format!=='WISH27.1' || !accounts(obj.all) || !accounts(obj.prior)) throw Error('请选择本工具保存的 JSON 名单备份。');
    const p = roster(obj.all.join('\n'),obj.prior.join('\n'),obj.round);
    p.sha = await fingerprint(p);
    if (!p.pool.length || p.sha!==obj.sha) throw Error('备份的名单标识不符，无法载入。');
    if (obj.index!==null && (!Number.isInteger(obj.index)||obj.index<1||obj.index>p.pool.length)) throw Error('备份结果不在名单内。');
    return p;
  }
  return {one,randomIndex,parseList,roster,fingerprint,token,parseTicket,verifyNumber,restore};
})();
if (typeof module!=='undefined' && module.exports) module.exports=WishCore;
