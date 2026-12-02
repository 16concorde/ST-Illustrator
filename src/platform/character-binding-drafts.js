import {deviceRecord} from './device-database.js';
import {assertSafeBindingData} from '../profiles/character-bindings.js';
// Small, device-local drafts only. User files remain the authoritative library.
export function createBindingDraftStore({scope,enabled=()=>true,indexedDBImpl=globalThis.indexedDB}){
    let queue=Promise.resolve();
    const available=()=>!!indexedDBImpl&&enabled();
    async function record(operation,value){
        if(!available())return null;
        const key=scope(),names=['ika-character-drafts-v2','meow-character-drafts-v2'];
        let selected=names[0],existing;
        for(const name of names){
            existing=await deviceRecord(indexedDBImpl,name,'drafts',key);
            if(scope()!==key)throw Error('账户已改变，未载入旧草稿');
            if(existing!==undefined){selected=name;break;}
        }
        return operation==='put'?deviceRecord(indexedDBImpl,selected,'drafts',key,'put',value):existing;
    }
    return {
        available,
        async load(){const value=await record('get');if(!value||value.schemaVersion!==2||Date.now()-value.updated>7*86400000)return [];assertSafeBindingData(value);if(new TextEncoder().encode(JSON.stringify(value)).length>512*1024||!Array.isArray(value.drafts)||value.drafts.length>8||value.drafts.some(pair=>!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||!pair[1]||typeof pair[1]!=='object'))throw Error('本机草稿格式无效');return value.drafts;},
        save(drafts){const entries=structuredClone([...drafts]).filter(([,draft])=>draft.dirty).slice(-8),value={schemaVersion:2,updated:Date.now(),drafts:entries};if(new TextEncoder().encode(JSON.stringify(value)).length>512*1024)return Promise.reject(Error('本机恢复草稿超过 512 KiB，请先保存部分对象'));const job=queue.then(()=>record('put',value));queue=job.catch(()=>{});return job;},
        settled:()=>queue,
    };
}
