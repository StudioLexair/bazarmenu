import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { productDraftKey, useBazarProductDraft, type BazarProductDraft } from './useBazarProductDraft';
const initial: BazarProductDraft = { title:'',description:'',store_category_id:'',bazar_category:'Ropa',price_cup:'',compare_price_cup:'',stock_qty:'',variantsText:'',image_url:'',is_featured:true,active:true };
const key = productDraftKey('user', 'biz');
function mount(scope='user:biz') {
  return renderHook(({scope}) => {
    const [draft,setDraft] = useState(initial);
    return { ...useBazarProductDraft(draft,setDraft,true,scope), draft, setDraft };
  }, {initialProps:{scope}});
}
beforeEach(()=>{localStorage.clear();vi.restoreAllMocks();});
describe('Private local product drafts',()=>{
 it('does not save an untouched form; persists all fields and compressed photo on change',()=>{
  const {result}=mount();act(()=>result.current.begin(initial,'user','biz'));expect(localStorage.getItem(key)).toBeNull();
  act(()=>result.current.setDraft({...initial,title:'Camisa',price_cup:'22.50',stock_qty:'0',image_url:'data:image/webp;base64,abc'}));
  expect(JSON.parse(localStorage.getItem(key)!).draft).toEqual(result.current.draft);
 });
 it('survives a full remount, requires explicit recovery, and clears after publication',()=>{
  const a=mount();act(()=>a.result.current.begin(initial,'user','biz'));act(()=>a.result.current.setDraft({...initial,title:'Privado'}));a.unmount();
  const b=mount();act(()=>b.result.current.begin(initial,'user','biz'));expect(b.result.current.draft.title).toBe('');expect(b.result.current.pending?.draft.title).toBe('Privado');
  act(()=>b.result.current.recover());expect(b.result.current.draft.title).toBe('Privado');
  act(()=>b.result.current.clear());expect(localStorage.getItem(key)).toBeNull();
 });
 it('isolates users, businesses and individual products',()=>{
  const {result}=mount();act(()=>result.current.begin(initial,'user','biz'));act(()=>result.current.setDraft({...initial,title:'Privado'}));
  act(()=>result.current.begin(initial,'other','biz'));expect(result.current.pending).toBeNull();
  act(()=>result.current.begin(initial,'user','other'));expect(result.current.pending).toBeNull();
  act(()=>result.current.begin({...initial,id:'p1'},'user','biz'));expect(result.current.pending).toBeNull();expect(localStorage.getItem(key)).toContain('Privado');
 });
 it('does not write an old editor into another business after scope changes',()=>{
  const {result,rerender}=mount();act(()=>result.current.begin(initial,'user','biz'));rerender({scope:'user:other'});act(()=>result.current.setDraft({...initial,title:'Wrong business'}));expect(localStorage.length).toBe(0);
 });
 it.each(['{broken',JSON.stringify({version:2}),JSON.stringify({version:1,updatedAt:Date.now()-31*86400000,draft:initial}),JSON.stringify({version:1,updatedAt:Date.now(),draft:{...initial,active:'yes'}})])('handles invalid, expired and obsolete storage safely: %s',raw=>{
  localStorage.setItem(key,raw);const {result}=mount();act(()=>result.current.begin(initial,'user','biz'));expect(result.current.pending).toBeNull();expect(result.current.draft).toEqual(initial);
 });
 it('reports storage denial without crashing or claiming saved',()=>{
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('quota','QuotaExceededError');});
  const {result}=mount();act(()=>result.current.begin(initial,'user','biz'));act(()=>result.current.setDraft({...initial,title:'Conservar abierto'}));expect(result.current.status).toContain('No se pudo guardar');expect(result.current.draft.title).toBe('Conservar abierto');
 });
 it('removes pending changes when reverted to the original fields',()=>{
  const {result}=mount();act(()=>result.current.begin(initial,'user','biz'));act(()=>result.current.setDraft({...initial,title:'Cambio'}));act(()=>result.current.setDraft(initial));expect(localStorage.getItem(key)).toBeNull();
 });
});
