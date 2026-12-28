import test from 'node:test';
import assert from 'node:assert/strict';
import {loadDraft, rememberDraft, saveDraft} from '../app/draft-store.ts';

const draft = value => ({value, palette:'sky', size:16, spacing:1.8});
const recoveryKey = 'qiuqiu-wechat-editor:recovery';
function storage() {
  const data = new Map();
  globalThis.localStorage = { getItem:k=>data.get(k) ?? null, setItem:(k,v)=>data.set(k,v) };
  return data;
}
function database(initial, fail = false) {
  let current = initial, opens = 0;
  globalThis.indexedDB = {open() {
    const req = {}; const delay = opens++ === 0 ? 10 : 0;
    setTimeout(() => {
      if (fail) { req.error = new Error('storage blocked'); req.onerror(); return; }
      req.result = { close() {}, transaction() {
        const tx = {objectStore() { return {
          get() { const read = {}; queueMicrotask(()=>{read.result=current;read.onsuccess();}); return read; },
          put(value) { current=value; queueMicrotask(()=>tx.oncomplete()); },
        }; }};
        return tx;
      }};
      req.onsuccess();
    }, delay);
    return req;
  }};
  return ()=>current;
}

test('Reload recovers the newest edit that has not reached IndexedDB', async()=>{
  storage(); database({...draft('older saved article'),updatedAt:1});
  rememberDraft(draft('latest text before the 300 ms save'));
  assert.equal((await loadDraft()).value,'latest text before the 300 ms save');
});
test('The newer IndexedDB record wins over an older recovery copy',async()=>{
  const local=storage();
  local.set(recoveryKey,JSON.stringify({...draft('older backup'),updatedAt:10}));
  database({...draft('newer saved text'),updatedAt:20});
  assert.equal((await loadDraft()).value,'newer saved text');
});
test('A recovery copy remains readable when IndexedDB is blocked',async()=>{
  storage(); rememberDraft(draft('recoverable')); database(undefined,true);
  assert.equal((await loadDraft()).value,'recoverable');
});
test('Legacy drafts keep their text and invalid formatting gets usable defaults',async()=>{
  storage(); database({value:'legacy text',palette:'removed-theme',size:Infinity,spacing:'wrong'});
  assert.deepEqual(await loadDraft(),{value:'legacy text',palette:'qiuqiu',size:17,spacing:1.8,updatedAt:0});
  database({value:null}); await assert.rejects(loadDraft());
});
test('Writes preserve edit order even when connection startup is delayed',async()=>{
  storage(); const read=database();
  await Promise.all([saveDraft({...draft('first'),updatedAt:1}),saveDraft({...draft('second'),updatedAt:2})]);
  assert.equal(read().value,'second');
  database(undefined,true); await assert.rejects(saveDraft(draft('failed write')));
  const recovered=database(); await saveDraft(draft('next write'));
  assert.equal(recovered().value,'next write');
});
test('Siji theme and its typography survive saving and reloading',async()=>{
  storage(); database();
  const value={value:'## 原稿不变',palette:'siji',size:16,spacing:2};
  await saveDraft(value);
  const restored=await loadDraft();
  for(const key of ['value','palette','size','spacing'])assert.equal(restored[key],value[key]);
  rememberDraft({...value,value:'恢复副本'});
  database(undefined,true);
  assert.equal((await loadDraft()).palette,'siji');
});
