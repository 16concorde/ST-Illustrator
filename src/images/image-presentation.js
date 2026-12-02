export function createImagePresentation(storage){
    const bindings=new WeakMap();
    async function load(image){
        const binding=bindings.get(image);
        if(!binding||binding.loading||!image.isConnected)return;
        binding.loading=true;
        try{
            const url=await storage.getDisplayURL(binding.ref,binding.thumbnail);
            if(bindings.get(image)!==binding||!image.isConnected){if(url.startsWith('blob:'))URL.revokeObjectURL(url);return;}
            if(url.startsWith('blob:'))binding.objectURL=url;
            image.src=url;
        }catch{if(bindings.get(image)===binding){image.alt='图片读取失败';image.dispatchEvent(new Event('error'));}}
    }
    const visible=globalThis.IntersectionObserver?new IntersectionObserver(entries=>{
        for(const {target,isIntersecting} of entries)if(isIntersecting){visible.unobserve(target);void load(target);}
    },{rootMargin:'240px'}):null;
    function attach(image){const binding=bindings.get(image);if(!binding)return;if(binding.lazy&&visible)visible.observe(image);else void load(image);}
    function release(image){
        const binding=bindings.get(image);visible?.unobserve(image);
        if(binding?.objectURL)URL.revokeObjectURL(binding.objectURL);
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
        dispose(){observer.disconnect();visible?.disconnect();visit([document.body],true,release);},
        bind(image,ref,{lazy=false,thumbnail=false}={}){
            if(bindings.get(image)?.ref===ref)return;
            release(image);bindings.set(image,{ref,lazy,thumbnail});
            image.removeAttribute('src');image.dataset.miaoOriginalUrl=image.dataset.ikaOriginalUrl=ref;
            if(lazy)image.loading='lazy';
            if(image.isConnected)attach(image);
        },
        async file({url,name}){
            const blob=await storage.getBlob(url),ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type];
            return {url,blob,name:ext?name.replace(/\.[^.]+$/,'')+'.'+ext:name};
        }
    };
}
