// One entry per source, shared across panel lifetimes. Only validated display
// text reaches storage. A zero timestamp keeps a dirty value available offline.
export function createOverviewSummary({key, current, valid, load, ttl, lifetime, now=Date.now, storage=()=>globalThis.localStorage}){
    let record, lastStored, revision=0, pending, controller, timer;
    const listeners=new Set();
    function read(){
        if(!current())return;
        if(key){
            try{
                const raw=storage().getItem(key);
                if(raw!==lastStored){
                    const data=JSON.parse(raw);
                    if(data && valid(data.text) && Number.isSafeInteger(data.at) && data.at>=0 && data.at<=now())record=data;
                    lastStored=raw;
                }
            }catch{/* Storage is optional. */}
        }
        return record;
    }
    function write(text,at){
        record={text,at};
        try{
            if(key){
                const raw=JSON.stringify(record);
                storage().setItem(key,raw);
                lastStored=raw;
            }
        }catch{/* Keep the in-memory result. */}
    }
    function capture(){
        read();
        const expected=revision,previous=lastStored;
        return text=>{
            if(expected!==revision || !current() || !valid(text))return;
            read();
            if(lastStored!==previous){
                if(record)for(const listener of listeners)listener(record.text);
                return;
            }
            ++revision;
            write(text,now());
            for(const listener of listeners)listener(text);
        };
    }
    function refresh(){
        const cached=read();
        if(!current() || pending || (cached?.at && now()-cached.at<ttl))return;
        const commit=capture();
        controller=new AbortController();
        const signal=controller.signal;
        const job=Promise.resolve().then(()=>{signal.throwIfAborted();return load(signal);}).then(value=>{commit(value);},()=>{}).finally(()=>{
            if(pending===job){pending=null;controller=null;}
        });
        pending=job;
    }
    function invalidate({forget=false}={}){
        if(!current())return;
        const cached=read();
        ++revision;
        controller?.abort();
        pending=null;
        if(forget){
            record=undefined;
            try{if(key)storage().removeItem(key);}catch{/* Memory-only storage. */}
            for(const listener of listeners)listener('—');
        }else if(cached?.at)write(cached.text,0);
        clearTimeout(timer);
        if(listeners.size)timer=setTimeout(refresh,100);
    }
    lifetime?.addEventListener('abort',()=>{
        ++revision;
        clearTimeout(timer);
        controller?.abort();
        listeners.clear();
    },{once:true});
    return {capture,invalidate,watch(listener,signal){
        if(!current() || signal.aborted)return;
        listeners.add(listener);
        const cached=read();
        if(cached)listener(cached.text);
        refresh();
        signal.addEventListener('abort',()=>{
            listeners.delete(listener);
            if(!listeners.size)clearTimeout(timer);
        },{once:true});
    }};
}
