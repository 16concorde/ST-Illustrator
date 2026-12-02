// SillyTavern uploads into one directory below user/images. Keep the prefix
// and each numeric suffix intact when shortening long display names.
export const ROLE_FOLDER_PREFIX='鱿鱿_';
const fold=value=>value.normalize('NFC').toLowerCase();
function cleanName(value){
    return String(value||'').normalize('NFC').replace(/[\x00-\x1f\x7f-\x9f%#<>:"/\\|?*]/g,'_').trim().replace(/[. ]+$/,'')||'未命名';
}
function folderName(base,number){
    const suffix=number?String(number):'';
    const name=base.slice(0,64-ROLE_FOLDER_PREFIX.length-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd().replace(/\.+$/,'');
    return ROLE_FOLDER_PREFIX+name+suffix;
}
export function isRoleFolder(name){
    return typeof name==='string'&&name.startsWith(ROLE_FOLDER_PREFIX)&&name.length>ROLE_FOLDER_PREFIX.length&&name.length<=64&&cleanName(name)===name.normalize('NFC');
}
function cardSlot(card,base){
    const stem=cleanName(card.avatar.replace(/\.png$/i,''));
    if(!fold(stem).startsWith(fold(base)))return null;
    const suffix=stem.slice(base.length);
    if(!suffix)return 0;
    return /^[1-9]\d{0,7}$/.test(suffix)?Number(suffix):null;
}
export function roleFolderRequest(context,archive){
    const active=context.characters?.[context.characterId];
    let base=cleanName(archive.cardName),slot=0,created='';
    if(archive.cardId.startsWith('card:')&&active){
        created=active.create_date??'';
        // Reserve the host's actual filename numbers first, even if the second
        // card generates first. Imported cards may have unrelated filenames.
        const peers=context.characters.filter(card=>card?.avatar&&fold(cleanName(card.name))===fold(base))
            .sort((a,b)=>a.avatar<b.avatar?-1:a.avatar>b.avatar?1:0);
        const slots=new Map(),used=new Set();
        for(const card of peers){
            const n=cardSlot(card,base);
            if(n!==null&&!used.has(n)){slots.set(card.avatar,n);used.add(n);}
        }
        let next=0;
        for(const card of peers)if(!slots.has(card.avatar)){
            while(used.has(next))next++;
            slots.set(card.avatar,next++);
        }
        slot=slots.get(active.avatar)??0;
    }else base=archive.cardId?'群聊_'+base:'未分类';
    return {base,slot,owner:JSON.stringify([archive.cardId,created,archive.cardName])};
}
export function chooseRoleFolder(request,owners,existing=[]){
    const {base,slot,owner}=request;
    const occupied=new Set(existing.map(fold));
    for(const [folder,id] of Object.entries(owners)){
        if(isRoleFolder(folder)&&id===owner)return folder;
        occupied.add(fold(folder));
    }
    let n=slot;
    while(occupied.has(fold(folderName(base,n))))n++;
    return folderName(base,n);
}
