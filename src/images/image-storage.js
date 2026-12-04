import {createThumbnailCache} from './thumbnail-cache.js';
import {randomId} from '../platform/browser-crypto.js';
import {prepareStoredImage} from './image-storage-format.js';
import {localImagePath} from './image-thumbnails.js';
import {imageDay} from '../core/core.js';
export const browserRef=value=>/^(?:ika|miao)-local:\/\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export function canonicalImageRef(url,base){return browserRef(url)?url:localImagePath(url,base);}
export function createImageStorage({folder,browser,userId,activeUser,scopeCurrent=()=>true,warn=()=>{}}){
    function check(){if(activeUser()!==userId||!scopeCurrent())throw Error('图片储存范围已切换，请刷新页面');}
    function adapter(ref){check();if(browserRef(ref))return browser;localImagePath(ref);return folder;}
    const pref='ika-image-location:'+userId;
    const thumbListeners=new Set();
    const thumbnailCache=createThumbnailCache({adapter,canonical:ref=>canonicalImageRef(ref),check,folder,browser,userId,onInvalidate:key=>{for(const fn of thumbListeners)fn(key);}});
    return {
        thumbnailCache,
        canonicalRef(ref){return canonicalImageRef(ref);},
        onThumbnailInvalidate(listener){thumbListeners.add(listener);return ()=>thumbListeners.delete(listener);},
        location(){try{return (localStorage.getItem(pref)??localStorage.getItem('meow-image-location:'+userId))==='browser'?'browser':'folder';}catch{return 'folder';}},
        async setLocation(value){check();if(value==='browser'){await browser.list();await navigator.storage?.persist?.().catch(()=>false);}localStorage.setItem(pref,value);},
        async usage(){check();const items=await browser.list(),estimate=await navigator.storage?.estimate?.();return {count:items.length,size:items.reduce((sum,i)=>sum+i.size,0),quota:estimate?.quota};},
        async save(data,{location,format,folder:directory,archive},name,record={},upload=false){
            check();
            const {blob,ext,metadata}=await prepareStoredImage(data,{name,format,record,archive,upload});
            const item={url:'ika-local://'+randomId(),name:name+'.'+ext,folder:directory,...archive,archive,userId,created:Date.now(),mimeType:blob.type,size:blob.size+new Blob([JSON.stringify(metadata)]).size,kind:record.kind||'chat',source:location};
            item.day=imageDay(item.name);check();
            const ref=await (location==='browser'?browser:folder).save(item,blob,metadata);
            try{thumbnailCache.ensure(ref,{source:blob}).catch(()=>{});}catch{/* The scope may already have expired. */}
            return ref;
        },
        async getBlob(ref){return adapter(ref).getBlob(ref);},
        async getMetadata(ref){return adapter(ref).getMetadata(ref);},
        async remove(ref){return thumbnailCache.remove(ref);},
        async getDisplayURL(ref,small=false){
            const store=adapter(ref);
            if(small)return URL.createObjectURL(await thumbnailCache.ensure(ref));
            if(store===browser)return URL.createObjectURL(await store.getBlob(ref));
            return ref;
        },
        async info(ref){const store=adapter(ref);return store===browser?store.info(ref):null;},
        async list(directory,source='all'){
            check();
            const readBrowser=async()=>{
                if(typeof indexedDB==='undefined')throw Error('当前环境无法访问 IndexedDB');
                return (await browser.list()).filter(item=>!directory||item.folder===directory);
            };
            const readFolder=async()=>(await folder.list(directory)).map(item=>({...item,source:'folder'}));
            if(source==='browser')return readBrowser();
            if(source==='folder')return readFolder();
            const results=await Promise.allSettled([readFolder(),readBrowser()]);
            if(results.every(r=>r.status==='rejected'))throw Error('文件夹和浏览器图库均读取失败');
            for(const [i,result] of results.entries())if(result.status==='rejected')warn((i?'浏览器':'文件夹')+'图库暂时无法读取');
            return results.flatMap(result=>result.status==='fulfilled'?result.value:[]);
        }
    };
}
