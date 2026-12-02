import {openDeviceDatabase} from '../platform/device-database.js';
function writeError(error){
    return error?.name==='QuotaExceededError'?Error('浏览器存储额度不足，图片保存失败'):error||Error('浏览器图片操作失败');
}

export function createBrowserStorage(userId){
    async function transaction(names,mode,work,{legacy=false,create=false}={}){
        const db=await openDeviceDatabase(indexedDB,(legacy?'meow':'ika')+'-images-v1:'+userId,
            create ? db=>{for(const name of stores)db.createObjectStore(name);} : undefined);
        if(!db)return undefined;
        try {
        return await new Promise((resolve,reject)=>{
            const tx=db.transaction(names,mode);
            let result;
            try{result=work(name=>tx.objectStore(name));}
            catch(error){tx.abort();reject(writeError(error));return;}
            tx.oncomplete=()=>resolve(result?.result);
            tx.onabort=()=>reject(writeError(tx.error));
        });
        } finally { db.close(); }
    }
    const stores=['catalog','images','thumbnails','metadata'];
    const get=(store,id)=>transaction([store],'readonly',s=>s(store).get(id),{legacy:id.startsWith('miao-local://')});
    return {
        async save(item,blob,thumbnail,metadata){
            await transaction(stores,'readwrite',s=>{
                for(const [store,value] of Object.entries({catalog:item,images:blob,thumbnails:thumbnail,metadata}))s(store).add(value,item.url);
            },{create:true});
            return item.url;
        },
        async getBlob(id,small){const blob=await get(small?'thumbnails':'images',id);if(!blob)throw Error('当前账户和设备上找不到这张图片');return blob;},
        getMetadata:id=>get('metadata',id),info:id=>get('catalog',id),
        async list(){
            const rows=[];
            for(const legacy of [false,true])rows.push(...(await transaction(['catalog'],'readonly',s=>s('catalog').getAll(),{legacy})??[]));
            return rows;
        },
        remove:id=>transaction(stores,'readwrite',s=>{for(const store of stores)s(store).delete(id);},{legacy:id.startsWith('miao-local://')})
    };
}
