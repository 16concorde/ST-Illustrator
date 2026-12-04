import {sha256} from '../platform/browser-crypto.js';
import {decodeImage} from './image-export.js';

export const THUMBNAIL_FOLDER='鱿鱿-缩略图';
export function localImagePath(url,base=location.href){
    const source=new URL(url,base),host=new URL(base),path=decodeURIComponent(source.pathname);
    if(source.origin!==host.origin||!path.startsWith('/user/images/')||path.includes('\\')||path.split('/').some(part=>part==='.'||part==='..'))throw Error('请选择当前酒馆保存的图片');
    return path;
}
export async function thumbnailName(url,base,ext='jpg'){return `thumb-${await sha256(localImagePath(url,base))}.${ext}`;}
export function thumbnailFolder(url,base){return localImagePath(url,base).split('/').pop().startsWith('ika-')?THUMBNAIL_FOLDER:'miao-nai-thumbnails';}
export async function thumbnailURL(url,base,ext){return `/user/images/${thumbnailFolder(url,base)}/${await thumbnailName(url,base,ext)}`;}
export function imageBlob(data){
    const text=String(data),match=/^data:(image\/[\w.+-]+);base64,/i.exec(text);
    const raw=match?text.slice(match[0].length):text,bytes=Uint8Array.from(atob(raw),char=>char.charCodeAt(0));
    return new Blob([bytes],{type:match?match[1].toLowerCase():'image/png'});
}
let canvasWebp=true;
export async function makeThumbnail(blob,preferWebp=true){
    const image=await decodeImage(blob),canvas=document.createElement('canvas');
    try{
        const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
        if(!width||!height)throw Error('图片尺寸无效');
        const scale=Math.min(1,384/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
        const context=canvas.getContext('2d');if(!context)throw Error('浏览器无法生成缩略图');
        const encode=(mime,quality)=>new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
        if(preferWebp&&canvasWebp){
            context.drawImage(image,0,0,canvas.width,canvas.height);
            const result=await encode('image/webp',0.75).catch(()=>null);
            if(result?.type==='image/webp')return result;
            canvasWebp=false;
        }
        context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
        const jpg=await encode('image/jpeg',0.76);
        if(jpg?.type!=='image/jpeg')throw Error('缩略图生成失败');
        return jpg;
    }finally{image.close?.();canvas.width=canvas.height=0;}
}
export function blobBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('图片读取失败'));reader.readAsDataURL(blob);});}
export function createThumbnails({fetchImage,saveImage,remove,originalExists,base=()=>location.href}){
    let hostWebp=true,verified=false;
    async function read(url){
        const response=await fetchImage(url,{cache:'no-cache'});
        if(response.status===404)return null;
        if(!response.ok)throw Error('缩略图读取失败 HTTP '+response.status);
        return response.blob();
    }
    async function verifyWebp(url){
        const blob=await read(url);
        if(!blob)throw Error('WebP 缩略图未能核验');
        const signature=new Uint8Array(await blob.slice(0,12).arrayBuffer());
        if(String.fromCharCode(...signature.slice(0,4))!=='RIFF'||String.fromCharCode(...signature.slice(8))!=='WEBP'){
            const png=signature[0]===137&&signature[1]===80&&signature[2]===78&&signature[3]===71;
            const jpeg=signature[0]===255&&signature[1]===216&&signature[2]===255;
            throw Object.assign(Error('宿主返回的图片格式不匹配'),{formatMismatch:png||jpeg});
        }
        const image=await decodeImage(blob);
        image.close?.();
    }
    return {
        verifyWebp,
        async ensure(ref,{source,force=false,check,changed}){
            const folder=thumbnailFolder(ref,base());
            const stem=(await thumbnailName(ref,base())).slice(0,-4),prefix=`/user/images/${folder}/${stem}`;
            if(!force&&!source){
                for(const ext of ['webp','jpg']){
                    check();
                    const cached=await read(prefix+'.'+ext);
                    if(cached)return cached;
                }
            }
            if(!source){
                check();
                const response=await fetchImage(ref);
                if(!response.ok)throw Object.assign(Error('原图读取失败 HTTP '+response.status),{missingOriginal:response.status===404});
                source=await response.blob();
            }
            check();
            let thumb=await makeThumbnail(source,hostWebp);
            async function upload(){
                const data=await blobBase64(thumb);
                check();
                try{await saveImage(data,folder,stem,thumb.type==='image/webp'?'webp':'jpg');}finally{changed();}
            }
            // The original may have been removed while canvas encoding was running.
            check();
            if(!await originalExists(ref))throw Object.assign(Error('原图不存在'),{missingOriginal:true});
            try{
                await upload();
                if(thumb.type==='image/webp'&&(force||!verified)){
                    check();await verifyWebp(prefix+'.webp');verified=true;
                }
            }
            catch(error){
                if(thumb.type!=='image/webp'||!(error.status===415||error.formatMismatch))throw error;
                hostWebp=false;check();
                if(error.formatMismatch){await remove(prefix+'.webp');check();}
                thumb=await makeThumbnail(source,false);
                await upload();
            }
            if(force&&thumb.type==='image/webp'){
                check();await remove(prefix+'.jpg');
            }
            return thumb;
        }
    };
}
