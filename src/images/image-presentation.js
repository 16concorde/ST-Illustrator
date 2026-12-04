const MAX_THUMBNAIL_CACHE=72;

export function createImagePresentation(storage){
    const bindings=new WeakMap(),thumbCache=new Map();
    const thumbKey=ref=>{try{return storage.canonicalRef?storage.canonicalRef(ref):ref;}catch{return ref;}};
    function revokeUnused(entry){
        if(entry?.evicted&&entry.uses===0&&entry.url.startsWith('blob:'))URL.revokeObjectURL(entry.url);
    }
    function evictThumb(key){
        const entry=thumbCache.get(key);
        if(!entry)return;
        thumbCache.delete(key);
        entry.evicted=true;
        revokeUnused(entry);
    }
    function pruneThumbs(){
        for(const [key,entry] of thumbCache){
            if(thumbCache.size<=MAX_THUMBNAIL_CACHE)break;
            if(entry.uses===0)evictThumb(key);
        }
    }
    function acquireThumb(key){
        const entry=thumbCache.get(key);
        if(!entry)return null;
        thumbCache.delete(key);
        thumbCache.set(key,entry);
        entry.uses++;
        return entry;
    }
    function cacheThumb(key,url){
        const existing=thumbCache.get(key);
        if(existing){
            if(existing.url===url)return existing;
            evictThumb(key);
        }
        const entry={url,uses:0,evicted:false};
        thumbCache.set(key,entry);
        pruneThumbs();
        return entry;
    }
    function releaseThumb(entry){
        if(!entry)return;
        entry.uses=Math.max(0,entry.uses-1);
        revokeUnused(entry);
    }
    const unsubInvalidate=storage.onThumbnailInvalidate?.(evictThumb);

    async function load(image){
        const binding=bindings.get(image);
        if(!binding||binding.loading||binding.thumbEntry||!image.isConnected)return;
        if(binding.thumbnail){
            const hit=acquireThumb(thumbKey(binding.ref));
            if(hit){binding.thumbEntry=hit;image.src=hit.url;return;}
        }
        binding.loading=true;
        try{
            const url=await storage.getDisplayURL(binding.ref,binding.thumbnail);
            if(binding.thumbnail&&url.startsWith('blob:')){
                const entry=cacheThumb(thumbKey(binding.ref),url);
                if(bindings.get(image)!==binding||!image.isConnected)return;
                entry.uses++;
                binding.thumbEntry=entry;
                binding.loading=false;
                image.src=entry.url;
                return;
            }
            if(bindings.get(image)!==binding||!image.isConnected){if(url.startsWith('blob:'))URL.revokeObjectURL(url);return;}
            if(url.startsWith('blob:'))binding.objectURL=url;
            binding.loading=false;
            image.src=url;
        }catch{if(bindings.get(image)===binding){binding.loading=false;binding.failed=true;image.alt='图片读取失败';image.dispatchEvent(new Event('error'));}}
    }
    const visible=globalThis.IntersectionObserver?new IntersectionObserver(entries=>{
        for(const {target,isIntersecting} of entries)if(isIntersecting){visible.unobserve(target);void load(target);}
    },{rootMargin:'240px'}):null;
    function attach(image){
        const binding=bindings.get(image);
        if(!binding||binding.thumbEntry)return;
        if(binding.thumbnail){
            const hit=acquireThumb(thumbKey(binding.ref));
            if(hit){binding.thumbEntry=hit;image.src=hit.url;return;}
        }
        if(binding.lazy&&visible)visible.observe(image);else void load(image);
    }
    function release(image){
        const binding=bindings.get(image);visible?.unobserve(image);
        if(binding?.thumbEntry){releaseThumb(binding.thumbEntry);image.removeAttribute('src');}
        if(binding?.objectURL){URL.revokeObjectURL(binding.objectURL);image.removeAttribute('src');}
        if(binding)bindings.set(image,{ref:binding.ref,lazy:binding.lazy,thumbnail:binding.thumbnail});
    }
    function visit(nodes,connected,action){
        for(const node of nodes){
            if(node.nodeType!==1||node.isConnected!==connected)continue;
            if(node.matches('img[data-ika-original-url]'))action(node);
            node.querySelectorAll('img[data-ika-original-url]').forEach(action);
        }
    }
    const observer=new MutationObserver(records=>{for(const r of records){visit(r.removedNodes,false,release);visit(r.addedNodes,true,attach);}});
    observer.observe(document.body,{childList:true,subtree:true});
    return {
        dispose(){
            unsubInvalidate?.();
            observer.disconnect();visible?.disconnect();visit([document.body],true,release);
            for(const key of [...thumbCache.keys()])evictThumb(key);
        },
        bind(image,ref,{lazy=false,thumbnail=false}={}){
            const existing=bindings.get(image);
            if(existing?.ref===ref&&existing.thumbnail===thumbnail&&existing.lazy===lazy&&!existing.failed)return;
            release(image);
            const binding={ref,lazy,thumbnail};
            bindings.set(image,binding);
            image.dataset.miaoOriginalUrl=image.dataset.ikaOriginalUrl=ref;
            if(lazy)image.loading='lazy';
            if(thumbnail){
                const hit=acquireThumb(thumbKey(ref));
                if(hit){binding.thumbEntry=hit;image.src=hit.url;return;}
            }
            image.removeAttribute('src');
            if(image.isConnected)attach(image);
        },
        async file({url,name}){
            const blob=await storage.getBlob(url),ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type];
            return {url,blob,name:ext?name.replace(/\.[^.]+$/,'')+'.'+ext:name};
        }
    };
}
