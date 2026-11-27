import {prepareImageExport} from './image-export.js';
import {readGenerationMetadata} from './image-metadata.js';
import {imageBlob,makeThumbnail} from './image-thumbnails.js';

export async function prepareStoredImage(data,{name,format,record,archive,upload}){
    const original=data instanceof Blob?data:imageBlob(data);
    const metadata={parsed:await readGenerationMetadata(original),record,archive};
    const {blob}=upload?{blob:original}:await prepareImageExport(original,name+'.png',format);
    const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type];
    if(!ext)throw Error('不支持的图片格式');
    const thumbnail=await makeThumbnail(blob);
    return {blob,ext,thumbnail,metadata};
}
