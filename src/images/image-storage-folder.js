import {blobBase64,localImagePath,thumbnailURL,THUMBNAIL_FOLDER,createThumbnails} from './image-thumbnails.js';
import {archiveImageURL} from './image-archives.js';
import {sha256} from '../platform/browser-crypto.js';

export function createFolderStorage({fetchImage,saveImage,saveThumbnail=saveImage,list,post,warn=()=>{}}){
    const removeCache=url=>removeFile('images/delete',url.slice(1),true);
    const thumbnails=createThumbnails({fetchImage,saveImage:saveThumbnail,remove:removeCache,originalExists});
    const metadataName=async url=>(localImagePath(url).split('/').pop().startsWith('ika-')?'ika-image-':'meow-image-')+await sha256(localImagePath(url))+'.json';
    async function removeFile(endpoint,path,optional=false){
        const res=await post(endpoint,{path});
        if(!res.ok&&!(optional&&res.status===404))throw Error('文件删除失败 HTTP '+res.status);
    }
    let supportsHead=true;
    async function originalExists(ref){
        const probe=()=>fetchImage(ref,supportsHead?{method:'HEAD',cache:'no-store'}:{headers:{Range:'bytes=0-0'},cache:'no-store'});
        let res=await probe();
        if(supportsHead&&[405,501].includes(res.status)){supportsHead=false;res=await probe();}
        if(!supportsHead)await res.body?.cancel();
        if(res.status===404)return false;
        if(!res.ok)throw Error('原图状态无法确认 HTTP '+res.status);
        return true;
    }
    return {
        list,
        async save(item,blob,metadata){
            const ext=item.name.split('.').pop();
            const expected=archiveImageURL(item.folder,item.name),name=await metadataName(expected);
            const res=await post('files/upload',{name,data:await blobBase64(new Blob([JSON.stringify(metadata)]))});
            if(!res.ok)throw Error('生成记录保存失败 HTTP '+res.status);
            let url;
            try{url=await saveImage(await blobBase64(blob),item.folder,item.name.slice(0,-ext.length-1),ext);}
            catch(error){
                // A timeout can follow a successful host write. Keep the sidecar in that case.
                const probe=await fetchImage(expected).catch(()=>null);
                if(probe?.status===404)await removeFile('files/delete','user/files/'+name,true);
                throw error;
            }
            return url;
        },
        async getBlob(url){localImagePath(url);const res=await fetchImage(url);if(!res.ok)throw Error('原图读取失败 HTTP '+res.status);return res.blob();},
        async getMetadata(url){const res=await fetchImage('/user/files/'+await metadataName(url));if(res.status===404)return null;if(!res.ok)throw Error('生成记录读取失败 HTTP '+res.status);return res.json();},
        ensureThumbnail:thumbnails.ensure,
        async cacheEntries(check){
            const entries=[];
            check();
            const listing=await post('images/folders',{});
            if(!listing.ok)throw Error('文件夹列表读取失败 HTTP '+listing.status);
            const directories=await listing.json();
            if(!Array.isArray(directories))throw Error('文件夹列表无效');
            for(const folder of [THUMBNAIL_FOLDER,'miao-nai-thumbnails']){
                if(!directories.includes(folder))continue;
                check();
                const res=await post('images/list',{folder});
                if(!res.ok)throw Error('缩略图目录读取失败 HTTP '+res.status);
                const names=await res.json();
                if(!Array.isArray(names))throw Error('缩略图目录无效');
                for(const name of names)if(/^thumb-[0-9a-f]{64}\.(jpg|webp)$/.test(name)){
                    entries.push({key:'/user/images/'+folder+'/'+name,ext:name.split('.').pop()});
                }
            }
            return entries;
        },
        originalExists,
        async cleanLegacyCopies(urls){
            const response=await post('images/list',{folder:'miao-nai-jpg'});
            if(!response.ok)throw Error('旧缓存目录读取失败');
            const existing=new Set(await response.json());let removed=0;
            for(const url of urls){
                localImagePath(url);
                const name='jpg-'+await sha256(new URL(url,location.href).pathname)+'.jpg';
                if(existing.delete(name)){await removeFile('images/delete','user/images/miao-nai-jpg/'+name,true);removed++;}
            }
            return removed;
        },
        async remove(url,check){
            const path=localImagePath(url);
            try{await removeFile('images/delete',path.slice(1));}
            catch(error){check();if(await originalExists(url))throw error;}
            for(const ext of ['webp','jpg']){
                const target=await thumbnailURL(url,undefined,ext);check();
                try{await removeCache(target);}catch{warn('原图已删除，缩略图清理失败');}
            }
            const legacyCopy='/user/images/miao-nai-jpg/jpg-'+await sha256(new URL(url,location.href).pathname)+'.jpg';check();
            try{await removeCache(legacyCopy);}catch{warn('旧 JPG 副本清理失败');}
            const name=await metadataName(url);check();
            try{await removeFile('files/delete','user/files/'+name,true);}catch{warn('原图已删除，生成记录文件清理失败');}
            check();
        }
    };
}
