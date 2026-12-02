import {archiveImageURL,archiveItems,imageArchiveLocation,validateArchivePath} from './image-archives.js';
import {isRoleFolder} from './role-folders.js';
import {imageDay} from '../core/core.js';

// Directory listings identify physical files. Catalog-only nested entries must
// also exist before they can appear in a gallery or a destructive selection.
export async function galleryInventory({current,legacy,listDirectories,listNames,listBrowser,exists,origin,directory}){
    const folders=new Set(),catalog=Object.create(null),rows=new Map(),issues=[];
    const safeFolder=folder=>{try{folders.add(validateArchivePath(folder));}catch{issues.push('已跳过无效目录');}};
    for(const folder of ['miao-nai','鱿鱿-例图'])safeFolder(folder);
    if(legacy?.folder)safeFolder(legacy.folder);
    for(const folder of legacy?.folders??[])safeFolder(folder);
    for(const settings of [legacy,current].filter(Boolean)){
        for(const [ref,item] of Object.entries(settings.imageArchive??{})){
            try{const {folder,name}=imageArchiveLocation(ref,origin),url=archiveImageURL(folder,name);catalog[url]={...item,folder,name};safeFolder(folder);}catch{issues.push('归档中有无法识别的图片引用');}
        }
    }
    let readable=0;
    try{
        const directories=await listDirectories();if(!Array.isArray(directories))throw Error();
        for(const folder of directories)if(isRoleFolder(folder))safeFolder(folder);
        for(const folder of folders){
            if(directory&&directory!==folder)continue;
            if(folder.includes('/')||!directories.includes(folder))continue;
            try{
                for(const name of await listNames(folder)){
                    if(typeof name!=='string'||!imageDay(name))continue;
                    const url=archiveImageURL(folder,name);
                    rows.set(url,{folder,name,day:imageDay(name),url,source:'folder'});
                }
            }catch{issues.push(folder+'：目录暂时无法读取');}
        }
        readable++;
    }catch{issues.push('酒馆目录列表暂时无法读取');}
    for(const [url,{folder,name}] of Object.entries(catalog))if((!directory||directory===folder)&&!rows.has(url)){
        try{
            if(await exists(url))rows.set(url,{url,folder,name,day:imageDay(name),source:'folder'});
            else issues.push(name+'：原图缺失');
        }catch{issues.push(name+'：原图暂时无法核验');}
    }
    // A file saved immediately before a settings save failed can still be
    // attributed to its registered directory. Only the per-image index knows the chat.
    const directoryOwners=new Map();
    for(const [folder,owner] of Object.entries(current?.imageFolderOwners??{})){
        if(!isRoleFolder(folder))continue;
        try{
            const [cardId,,cardName]=JSON.parse(owner);
            if(typeof cardId==='string'&&typeof cardName==='string')directoryOwners.set(folder,{cardId,cardName});
        }catch{/* An unreadable reservation cannot establish ownership. */}
    }
    for(const [url,row] of rows)if(!catalog[url]&&directoryOwners.has(row.folder))catalog[url]=directoryOwners.get(row.folder);
    const items=archiveItems([...rows.values()],catalog);
    if(listBrowser){
        try{
            const browserItems=await listBrowser();
            items.push(...(directory?browserItems.filter(item=>item.folder===directory):browserItems));
            readable++;
        }catch{issues.push('当前设备浏览器图库暂时无法读取');}
    }
    if(!readable&&!items.length)throw Error(issues.join('；'));
    return {items,issues};
}
