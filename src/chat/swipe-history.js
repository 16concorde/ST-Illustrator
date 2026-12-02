const current={ID:'ika',STORE:'ika_image_swipes'},legacy={ID:'miao_nai_image',STORE:'miao_nai_image_swipes'};
function format(message,swipe,slot){
    if(message[current.STORE]?.[swipe]?.[slot])return current;
    if(message[legacy.STORE]?.[swipe]?.[slot])return legacy;
    return current;
}

const promptOf=slot=>slot.replace(/^(?:body:)?\d+:/,'').replace(/\s+/g,' ').trim();
const containsImage=(record,url)=>record.url===url||record.versions?.some(v=>v.url===url);
// ST replaces message.extra when switching/regenerating swipes. This ledger
// lives on the message itself; mirrors keep native swipe snapshots compatible.
export function migrateSwipeImages(message){
    let changed=false;
    for(const {ID,STORE} of [legacy,current])for(const extra of [message.extra,...(message.swipe_info||[]).map(info=>info?.extra)]){
        for(const [legacyKey,record] of Object.entries(extra?.[ID]||{})){
            const match=/^(\d+):([\s\S]+)$/.exec(legacyKey);if(!match||!record?.url&&!record?.versions?.length)continue;
            const pages=message[STORE]??={},page=pages[match[1]]??={};
            if(Object.entries(page).some(([slot,current])=>slot!==match[2]&&promptOf(slot)===promptOf(match[2])&&containsImage(current,record.url)))continue;
            if(!page[match[2]]){page[match[2]]=structuredClone(record);changed=true;}
        }
    }
    return changed;
}
// Build a shallow ledger for reads. Unopened legacy mirrors stay byte-for-byte
// unchanged until the caller explicitly writes a new version or selects a swipe.
function readLedger(message,owner){
    const ledger=Object.fromEntries(Object.entries(message[owner.STORE]??{}).map(([k,page])=>[k,{...page}]));
    for(const extra of [message.extra,...(message.swipe_info??[]).map(info=>info?.extra)]){
        for(const [key,record] of Object.entries(extra?.[owner.ID]??{})){
            const m=/^(\d+):([\s\S]+)$/.exec(key);if(!m||!record?.url&&!record?.versions?.length)continue;
            const page=ledger[m[1]]??={};
            if(!page[m[2]]&&!Object.entries(page).some(([slot,r])=>promptOf(slot)===promptOf(m[2])&&containsImage(r,record.url)))page[m[2]]=record;
        }
    }
    return ledger;
}
export function readSwipeImage(message,swipe,slot,allowPromptFallback=false,legacySlot){
    const page={...readLedger(message,legacy)[swipe],...readLedger(message,current)[swipe]};
    if(page[slot])return page[slot];
    if(legacySlot&&page[legacySlot])return page[legacySlot];
    const candidates=allowPromptFallback?Object.entries(page).filter(([other])=>promptOf(other)===promptOf(slot)):[];
    return candidates.length===1?candidates[0][1]:undefined;
}
export function writeSwipeImage(message,swipe,slot,record,owner){
    if(!owner){
        migrateSwipeImages(message);
        owner=format(message,swipe,slot);
        if(!message[owner.STORE]?.[swipe]?.[slot]){
            for(const source of [current,legacy]){
                const prior=Object.entries(message[source.STORE]?.[swipe]??{}).filter(([old,r])=>promptOf(old)===promptOf(slot)&&containsImage(record,r.url));
                if(prior.length===1){owner=source;break;}
            }
        }
    }
    const {ID,STORE}=owner;
    const pages=message[STORE]??={};(pages[swipe]??={})[slot]=record;
    // Reasoning/formatting can change a raw block's numeric index. A unique
    // matching prompt keeps its existing versions instead of becoming a new card.
    const aliases=Object.keys(pages[swipe]).filter(other=>other!==slot&&promptOf(other)===promptOf(slot));
    if(aliases.length===1&&containsImage(record,pages[swipe][aliases[0]].url)){
        const alias=aliases[0];delete pages[swipe][alias];
        for(const extra of [message.extra,message.swipe_info?.[swipe]?.extra])if(extra?.[ID])delete extra[ID][`${swipe}:${alias}`];
    }
    const legacyKey=`${swipe}:${slot}`;
    if((message.swipe_id??0)===swipe){message.extra??={};(message.extra[ID]??={})[legacyKey]=structuredClone(record);}
    message.swipe_info??=[];message.swipe_info[swipe]??={};message.swipe_info[swipe].extra??={};
    (message.swipe_info[swipe].extra[ID]??={})[legacyKey]=structuredClone(record);
}
export function moveSwipeImage(message,swipe,from,to,record){
    migrateSwipeImages(message);
    const {ID,STORE}=format(message,swipe,from);
    if(from!==to){
        if(message[STORE]?.[swipe])delete message[STORE][swipe][from];
        for(const extra of [message.extra,message.swipe_info?.[swipe]?.extra])if(extra?.[ID])delete extra[ID][`${swipe}:${from}`];
    }
    if(record)writeSwipeImage(message,swipe,to,record,{ID,STORE});
}
export function swipeImageRecords(message){
    return [legacy,current].flatMap(owner=>Object.entries(readLedger(message,owner)).flatMap(([swipe,records])=>Object.entries(records).map(([slot,record])=>({swipe:Number(swipe),slot,record,owner}))));
}
export function removeSwipeImages(message,removed){
    migrateSwipeImages(message);
    for(const {ID,STORE} of [legacy,current]){
    if(!message[STORE])continue;
    const shifted={};for(const [swipe,records] of Object.entries(message[STORE]))if(Number(swipe)!==removed)shifted[Number(swipe)>removed?Number(swipe)-1:Number(swipe)]=records;
    message[STORE]=shifted;
    if(message.extra)delete message.extra[ID];for(const info of message.swipe_info||[])if(info?.extra)delete info.extra[ID];
    for(const [swipe,records] of Object.entries(shifted))for(const [slot,record] of Object.entries(records))writeSwipeImage(message,Number(swipe),slot,record,{ID,STORE});
    }
}
