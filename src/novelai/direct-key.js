import {deviceRecord} from '../platform/device-database.js';
// Key material never enters extension settings or uploaded Vibe files.
export function createKeyVault(scope,{indexedDBImpl=globalThis.indexedDB}={}){
    let sessionKey='';
    const names=['ika-novelai-direct-key','miao-nai-direct-key'];
    const record=(name,operation,value)=>deviceRecord(indexedDBImpl,name,'keys',scope,operation,value);
    async function stored(){
        for(const name of names){
            const value=await record(name,'get');
            if(value)return {name,value};
        }
        return {name:names[0],value:''};
    }
    const forgetPersistent=async()=>{if(indexedDBImpl)for(const name of names)await record(name,'delete');};
    const persist=async value=>record((await stored()).name,'put',value);
    const get=async()=>sessionKey||(indexedDBImpl?(await stored()).value:'');
    return {
        get,
        async set(value,remember=false){if(remember)await persist(value);else await forgetPersistent();sessionKey=value;},
        async remember(remember){const key=await get();if(remember&&key)await persist(key);else if(!remember){await forgetPersistent();sessionKey=key;}return Boolean(key);},
        async status(){const key=await get(),saved=indexedDBImpl?(await stored()).value:'';return {available:!!key,persistent:!!key&&saved===key};},
        forgetPersistent,
        async clear(){await forgetPersistent();sessionKey='';},
    };
}

export const IKA_SECRET_LABEL='鱿鱿绘';

export function maskedSecretValue(key){
    const value=String(key||'');
    if(!value)return '';
    if(value.length<=10)return '*'.repeat(10);
    return '*'.repeat(7)+value.slice(-3);
}

export function secretValueMatchesKey(stateValue,key){
    if(typeof stateValue!=='string'||!stateValue||!key)return false;
    return stateValue===key||stateValue===maskedSecretValue(key);
}

const isMaskedSecretValue=value=>/^\*{7}.{3}$|^\*{10}$/.test(value);

export async function findDuplicateSecretIds(entries,{label=IKA_SECRET_LABEL,canExpose=false,readSecretById}={}){
    if(!Array.isArray(entries))return [];
    const ikaEntries=entries.filter(entry=>entry&&entry.label===label&&typeof entry.id==='string'&&entry.id);
    if(ikaEntries.length<=1)return [];

    const buckets=new Map();
    for(const entry of ikaEntries){
        const raw=typeof entry.value==='string'?entry.value:'';
        if(!raw)continue;
        let bucket=buckets.get(raw);
        if(!bucket){bucket=[];buckets.set(raw,bucket);}
        bucket.push(entry);
    }
    const repeated=[...buckets.entries()].filter(([,bucket])=>bucket.length>1);
    if(!repeated.length)return [];

    const hasMasked=repeated.some(([raw])=>isMaskedSecretValue(raw));
    const expose=hasMasked?(typeof canExpose==='function'?Boolean(await canExpose()):Boolean(canExpose)):false;

    const groups=new Map();
    const pushGroup=(key,entry)=>{
        let group=groups.get(key);
        if(!group){group=[];groups.set(key,group);}
        group.push(entry);
    };

    for(const [raw,bucket] of repeated){
        if(isMaskedSecretValue(raw)){
            if(expose&&typeof readSecretById==='function'){
                for(const entry of bucket){
                    let plain='';
                    try{plain=await readSecretById(entry.id);}catch{plain='';}
                    if(typeof plain==='string'&&plain)pushGroup('exact:'+plain,entry);
                }
            }else if(!/^\*+$/.test(raw)){
                for(const entry of bucket)pushGroup('masked:'+raw,entry);
            }
        }else{
            for(const entry of bucket)pushGroup('exact:'+raw,entry);
        }
    }

    const ids=[],seen=new Set();
    for(const group of groups.values()){
        if(group.length<=1)continue;
        const keeper=group.find(entry=>entry.active)||group[group.length-1];
        for(const entry of group){
            if(entry.id===keeper.id||seen.has(entry.id))continue;
            seen.add(entry.id);
            ids.push(entry.id);
        }
    }
    return ids;
}

// The host owns the portable credential. Only a matching device copy can serve
// browser-direct requests when the host restricts secret readback.
export function createAccountKeyVault({device,readHost,writeHost,listHost,deleteHost,refreshHost,getHash,getSecretId,setSecretId,fingerprint,assertUser,label=IKA_SECRET_LABEL}){
    return {
        async get(){
            assertUser();
            const hostKey=await readHost();
            assertUser();
            if(hostKey)return hostKey;
            const hash=getHash();
            if(!hash)return '';
            const local=await device.get();
            assertUser();
            return local&&await fingerprint(local)===hash?local:'';
        },
        async set(key){
            assertUser();
            if(!key)throw Error('请填写 API Key');
            const hash=await fingerprint(key);
            assertUser();
            const knownHash=getHash();
            await refreshHost?.();
            assertUser();
            const listed=listHost?.();
            const entries=Array.isArray(listed)?listed:null;

            if(entries!==null){
                const ikaEntries=entries.filter(entry=>entry&&entry.label===label&&typeof entry.id==='string'&&entry.id);
                const activeEntry=entries.find(entry=>entry&&entry.active);
                let alreadyActiveSameKey=false;
                if(activeEntry&&activeEntry.label===label){
                    if(activeEntry.value===key){
                        alreadyActiveSameKey=true;
                    }else if(knownHash&&knownHash===hash&&secretValueMatchesKey(activeEntry.value,key)){
                        alreadyActiveSameKey=true;
                    }else{
                        const hostKey=await readHost();
                        assertUser();
                        if(hostKey===key)alreadyActiveSameKey=true;
                    }
                }
                if(alreadyActiveSameKey){
                    const redundantIds=ikaEntries.map(entry=>entry.id).filter(id=>id!==activeEntry.id);
                    if(redundantIds.length&&typeof deleteHost==='function'){
                        let deleted=false;
                        for(const id of redundantIds){
                            try{await deleteHost(id);deleted=true;}catch{}
                        }
                        if(deleted)await refreshHost?.();
                    }
                    setSecretId?.(activeEntry.id);
                    assertUser();
                    await device.set(key,true);
                    return {written:false,id:activeEntry.id};
                }
                const previousIds=ikaEntries.map(entry=>entry.id);
                const newId=await writeHost(key);
                if(newId===null||newId===undefined)throw Error('酒馆未能保存 Key，请检查连接或权限');
                assertUser();
                const nextId=typeof newId==='string'?newId:'';
                setSecretId?.(nextId);
                if(previousIds.length&&typeof deleteHost==='function'){
                    let deleted=false;
                    for(const id of previousIds){
                        if(id===nextId)continue;
                        try{await deleteHost(id);deleted=true;}catch{}
                    }
                    if(deleted)await refreshHost?.();
                }
                assertUser();
                await device.set(key,true);
                return {written:true,id:nextId};
            }

            const previousId=getSecretId?.()||'';
            if(knownHash&&knownHash===hash){
                await device.set(key,true);
                return {written:false,id:previousId};
            }
            const newId=await writeHost(key);
            if(newId===null||newId===undefined)throw Error('酒馆未能保存 Key，请检查连接或权限');
            assertUser();
            const nextId=typeof newId==='string'?newId:'';
            setSecretId?.(nextId);
            if(previousId&&previousId!==nextId&&typeof deleteHost==='function'){
                try{await deleteHost(previousId);}catch{}
            }
            assertUser();
            await device.set(key,true);
            return {written:true,id:nextId};
        },
    };
}
