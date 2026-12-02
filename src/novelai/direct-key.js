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

// The host owns the portable credential. Only a matching device copy can serve
// browser-direct requests when the host restricts secret readback.
export function createAccountKeyVault({device,readHost,writeHost,getHash,fingerprint,assertUser}){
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
            if(await writeHost(key)===null)throw Error('酒馆未能保存 Key，请检查连接或权限');
            assertUser();
            await device.set(key,true);
        },
    };
}
