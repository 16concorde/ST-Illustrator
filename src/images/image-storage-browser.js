function writeError(error){
    return error?.name==='QuotaExceededError'?Error('浏览器存储额度不足，图片保存失败'):error||Error('浏览器图片操作失败');
}

export function createBrowserStorage(userId){
    let opening;
    async function database(){
        if(!opening)opening=new Promise((resolve,reject)=>{
            const req=indexedDB.open('meow-images-v1:'+userId,1);
            req.onupgradeneeded=()=>{for(const name of ['catalog','images','thumbnails','metadata'])req.result.createObjectStore(name);};
            req.onerror=()=>reject(req.error);
            req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=null;};resolve(db);};
        }).catch(error=>{opening=null;throw error;});
        return opening;
    }
    async function transaction(names,mode,work){
        const db=await database();
        return new Promise((resolve,reject)=>{
            const tx=db.transaction(names,mode);
            let result;
            try{result=work(name=>tx.objectStore(name));}
            catch(error){tx.abort();reject(writeError(error));return;}
            tx.oncomplete=()=>resolve(result?.result);
            tx.onabort=()=>reject(writeError(tx.error));
        });
    }
    const stores=['catalog','images','thumbnails','metadata'];
    const get=(store,id)=>transaction([store],'readonly',s=>s(store).get(id));
    return {
        async save(item,blob,thumbnail,metadata){
            await transaction(stores,'readwrite',s=>{
                for(const [store,value] of Object.entries({catalog:item,images:blob,thumbnails:thumbnail,metadata}))s(store).add(value,item.url);
            });
            return item.url;
        },
        async getBlob(id,small){const blob=await get(small?'thumbnails':'images',id);if(!blob)throw Error('当前账户和设备上找不到这张图片');return blob;},
        getMetadata:id=>get('metadata',id),info:id=>get('catalog',id),
        list:()=>transaction(['catalog'],'readonly',s=>s('catalog').getAll()),
        remove:id=>transaction(stores,'readwrite',s=>{for(const store of stores)s(store).delete(id);})
    };
}
