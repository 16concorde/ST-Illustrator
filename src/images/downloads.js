// Use one native save gesture per file and preserve the stored MIME type.
export async function downloadImageSelection(images,{getFile,saveBlob}){
    if(!images.length)throw Error('请先勾选图片');
    for(const image of images){
        const {blob,name}=await getFile(image);
        const result=await saveBlob(blob,name);
        if(result?.delivered===false)break;
    }
}
