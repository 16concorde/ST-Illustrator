import {blobBase64,localImagePath,thumbnailURL,thumbnailFolder,createThumbnails} from './image-thumbnails.js';
import {archiveImageURL} from './image-archives.js';
import {sha256} from '../platform/browser-crypto.js';

export function createFolderStorage({fetchImage,saveImage,list,post,warn=()=>{}}){
    const thumbnails=createThumbnails({fetchImage,saveImage});
    const metadataName=async url=>(localImagePath(url).split('/').pop().startsWith('ika-')?'ika-image-':'meow-image-')+await sha256(localImagePath(url))+'.json';
    async function removeFile(endpoint,path,optional=false){
        const res=await post(endpoint,{path});
        if(!res.ok&&!(optional&&res.status===404))throw Error('文件删除失败 HTTP '+res.status);
    }
    return {
        list,
        async save(item,blob,thumbnail,metadata){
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
            try{await saveImage(await blobBase64(thumbnail),thumbnailFolder(url),(await thumbnailURL(url)).split('/').pop().slice(0,-4),'jpg');}
            catch{warn('原图已保存，缩略图可在图库中补建');}
            return url;
        },
        async getBlob(url){localImagePath(url);const res=await fetchImage(url);if(!res.ok)throw Error('原图读取失败 HTTP '+res.status);return res.blob();},
        async getMetadata(url){const res=await fetchImage('/user/files/'+await metadataName(url));if(res.status===404)return null;if(!res.ok)throw Error('生成记录读取失败 HTTP '+res.status);return res.json();},
        thumbnail:thumbnailURL,
        rebuildThumbnail:url=>thumbnails.ensure(url),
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
        async remove(url){
            const path=localImagePath(url);
            await removeFile('images/delete',(await thumbnailURL(url)).slice(1),true);
            await removeFile('images/delete','user/images/miao-nai-jpg/jpg-'+await sha256(new URL(url,location.href).pathname)+'.jpg',true);
            await removeFile('images/delete',path.slice(1));
            await removeFile('files/delete','user/files/'+await metadataName(url),true);
        }
    };
}
