// One decoder per account. Both gallery reads and post-save work join the same job.
export function createThumbnailCache({adapter,canonical,check,folder,browser,userId,onInvalidate}){
    let tail=Promise.resolve();
    const pending=new Map(),deleting=new Set(),failures=new Map(),statistics=new Map();
    async function locked(store,work){
        // Coordinate deletion with uploads already in flight in other tabs.
        const locks=globalThis.navigator?.locks;
        if(!locks)return work();
        const source=store===browser?'browser':'folder';
        let acquired=false;
        try{
            return await locks.request('ika-thumbnail:'+userId+':'+source,()=>{acquired=true;return work();});
        }catch(error){
            if(acquired||error.name!=='SecurityError')throw error;
            return work();
        }
    }
    function ensure(ref,options={}){
        const key=canonical(ref),store=adapter(ref);
        function valid(){
            check();
            if(deleting.has(key)||options.cancelled?.())throw Error('缩略图任务已取消');
        }
        valid();
        const previous=pending.get(key);
        if(previous&&(!options.force||previous.force))return previous.promise;
        const failure=failures.get(key);
        if(!options.force&&failure?.until>Date.now())return Promise.reject(failure.error);
        const job={force:options.force};
        job.promise=tail.then(async()=>{
            if(options.source)await new Promise(resolve=>setTimeout(resolve,0));
            valid();
            const blob=await locked(store,()=>{
                valid();
                return store.ensureThumbnail(ref,{...options,check:valid,changed:()=>statistics.delete(store)});
            });
            valid();failures.delete(key);
            if(options.force)onInvalidate?.(key);
            return blob;
        }).catch(error=>{
            if(!deleting.has(key)&&!options.cancelled?.()){
                if(failures.size>=512)failures.delete(failures.keys().next().value);
                failures.set(key,{error,until:Date.now()+(error.missingOriginal?300000:5000)});
            }
            throw error;
        }).finally(()=>{if(pending.get(key)===job)pending.delete(key);});
        pending.set(key,job);
        tail=job.promise.then(()=>{},()=>{});
        return job.promise;
    }
    async function remove(ref){
        const key=canonical(ref),store=adapter(ref);
        deleting.add(key);
        try{
            await pending.get(key)?.promise.catch(()=>{});
            await locked(store,()=>{check();return store.remove(ref,check);});
        }finally{deleting.delete(key);failures.delete(key);statistics.delete(store);onInvalidate?.(key);}
    }
    const backend=source=>source==='browser'?browser:folder;
    async function stats(source){
        check();
        const store=backend(source),previous=statistics.get(store);
        if(previous&&previous.until>Date.now())return previous.promise;
        const promise=store.cacheEntries(check).then(entries=>{
            check();
            return {count:entries.length,webp:entries.filter(e=>e.ext==='webp').length,jpg:entries.filter(e=>e.ext==='jpg').length,
                bytes:source==='browser'?entries.reduce((n,e)=>n+e.size,0):null};
        });
        statistics.set(store,{promise,until:Date.now()+15000});
        try{return await promise;}
        catch(error){if(statistics.get(store)?.promise===promise)statistics.delete(store);throw error;}
    }
    async function manage({source,mode,refs=[],cancelled,progress}){
        check();
        if(!['fill','rebuild'].includes(mode))throw Error('未知缩略图生成方式');
        const unique=new Map(refs.map(ref=>[canonical(ref),ref]));
        const selected=[...unique.values()].filter(ref=>adapter(ref)===backend(source));
        const result={total:selected.length,done:0,failed:0};
        progress({...result});
        for(const ref of selected){
            if(cancelled())break;
            check();
            try{await ensure(ref,{force:mode==='rebuild',cancelled});result.done++;}
            catch{if(cancelled())break;check();result.failed++;}
            progress({...result});
        }
        return result;
    }
    return {ensure,remove,stats,manage};
}
