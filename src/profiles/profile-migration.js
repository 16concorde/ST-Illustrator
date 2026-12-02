import {defaults, normalizeProfile} from '../core/core.js';
import {jsonEqual} from '../platform/settings-save.js';
import {randomId,sha256} from '../platform/browser-crypto.js';
import {vibeModelKeys,vibeSummary} from '../vibe/vibe.js';

const numeric=['width','height','steps','scale','seed','guidanceRescale'];
function comparable(profile) {
    const p=normalizeProfile(profile);
    return Object.fromEntries([...Object.keys(defaults).filter(k=>k!=='name'),'vibes'].map(k=>[k,
        k==='vibes'?(p.vibes??[]).map(v=>[v.id,v.key,Number(v.strength??0.6)]):numeric.includes(k)?Number(p[k]):p[k]]));
}
const bytes = raw=>Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
function migrationDescriptions(){
    const hashes=new Map(), descriptions=new WeakMap();
    function digest(raw){
        if(!hashes.has(raw))hashes.set(raw,sha256(bytes(raw)));
        return hashes.get(raw);
    }
    return item=>{
        if(!descriptions.has(item))descriptions.set(item,describe(item,digest));
        return descriptions.get(item);
    };
}
async function describe(item,digest) {
    const variants=[];
    for(const [model,group] of Object.entries(item.encodings))for(const [key,v] of Object.entries(group)){
        variants.push({model,key,info:v.params.information_extracted,hash:await digest(v.encoding)});
    }
    return {item,variants,image:item.image?await digest(item.image):null};
}
const same=(a,b)=>a.model===b.model&&a.info===b.info&&a.hash===b.hash;
async function matchVibe(source,row,input,library){
    const matches=library.filter(target=>input.image&&target.image ? input.image===target.image :
        input.variants.some(v=>target.variants.some(w=>same(v,w))));
    if(matches.length>1)throw Error('有多个目标素材与编码相符，请先核对目标库');
    const target=matches[0],data=structuredClone(target?.item??{...row.data,encodings:{}});
    if(!target){
        const signature=[input.image,input.variants.map(v=>[v.model,v.info,v.hash]).sort()];
        const hash=input.signatureHash??=await sha256(JSON.stringify(signature));
        data.id=[hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20,32)].join('-');
    }
    let changed=!target,conflict=false;
    if(!data.image&&row.data.image){data.image=row.data.image;changed=true;}
    const keys=new Map();
    for(const variant of input.variants){
        const found=target?.variants.find(v=>same(v,variant));
        let key=found?.key??variant.key;
        if(!found){
            const group=data.encodings[variant.model]??={};
            if(target?.variants.some(v=>v.model===variant.model&&v.info===variant.info))conflict=true;
            if(Object.hasOwn(group,key))key='ika-'+variant.hash;
            group[key]=row.data.encodings[variant.model][variant.key];changed=true;
        }
        keys.set(JSON.stringify([variant.model,variant.key]),key);
    }
    if(row.members.length){
        const members=data.migrationMembers??=[];
        for(const member of row.members){
            const entry={source,...member};
            if(!members.some(m=>JSON.stringify(m)===JSON.stringify(entry))){members.push(entry);changed=true;}
        }
        data.migrationMembers=members;
    }
    return {id:row.id,data,base:target?.item,keys,changed,conflict,variants:input.variants,members:row.members};
}
function profileIndex(profiles){
    const byContent=new Map(),byName=new Map();
    function add(profile,content=comparable(profile)){
        const key=JSON.stringify(content);
        if(!byContent.has(key))byContent.set(key,profile);
        if(!byName.has(profile.name))byName.set(profile.name,content);
    }
    for(const profile of profiles)add(profile);
    return {byContent,byName,add};
}
function matchProfile(row,vibes,profiles){
    const value=structuredClone(row.value),dependencies=[];
    for(const binding of value.vibes){
        const vibe=vibes.find(v=>v.id===binding.id);
        const key=vibe?.keys.get(JSON.stringify([vibeModelKeys[value.model],binding.key]));
        if(!key)throw Error('关联的 Vibe 或当前模型编码不可读，请先核对依赖');
        if(vibe.changed)dependencies.push(vibe.id);
        binding.id=vibe.data.id;binding.key=key;
        if(!Number.isFinite(+binding.strength)&&binding.strength!==undefined || +(binding.strength??0.6)<0 || +(binding.strength??0.6)>1)throw Error('Vibe 强度无效');
    }
    if(value.vibes.length>4&&value.vibeMode!=='random')throw Error('目标同时最多使用 4 个 Vibe，可单独迁移素材');
    const content=comparable(value);
    const existing=profiles.byContent.get(JSON.stringify(content));
    const named=profiles.byName.get(value.name);
    const differences=named?Object.keys(content).filter(k=>JSON.stringify(content[k])!==JSON.stringify(named[k])):[];
    return {...row,value,dependencies,existing:existing?.name,changed:!existing,differences,previewDiff:!!row.preview&&row.preview!==existing?.preview?.url};
}

export async function compareMigration(source,input,profiles,library,index){
    const describeItem=migrationDescriptions();
    return compareSnapshot(source,input,profileIndex(profiles),await Promise.all(library.map(describeItem)),describeItem,index);
}
async function compareSnapshot(source,input,profiles,targets,describeItem,index){
    const vibes=[],rows=[],issues=[...input.issues];
    for(const v of input.vibes){
        try{
            const match=await matchVibe(source,v,await describeItem(v.data),targets);
            if(index&&match.base&&!matchesIndex(match.base,index))match.changed=true;
            vibes.push(match);
        }
        catch(error){issues.push(v.data.name+'：'+error.message);}
    }
    for(const [i,row] of input.profiles.entries()){
        try{rows.push({...matchProfile(row,vibes,profiles),index:i});}
        catch(error){issues.push(row.value.name+'：'+error.message);}
    }
    return {found:input.found,profiles:rows,vibes,issues};
}

// Only verified files are published to the settings index. Deterministic file IDs
// let a retry recognize a successful upload after a lost settings acknowledgement.
function matchesIndex(item,index){return jsonEqual(vibeSummary(item),index.find(i=>i.id===item.id));}
export async function commitMigration({source,input,choice,profiles,library,index,stage,commit,check}){
    check();
    const describeItem=migrationDescriptions(),indexed=profileIndex(profiles);
    const targets=await Promise.all(library.map(describeItem));
    const preview=await compareSnapshot(source,input,indexed,targets,describeItem,index);
    for(const p of preview.profiles.filter(p=>choice.profiles.includes(p.index))){
        if(p.dependencies.some(id=>!choice.vibes.includes(id)))throw Error('请勾选画师串依赖的 Vibe，或取消选择该串');
    }
    const added=[],summaries=[];
    for(const row of input.vibes.filter(v=>choice.vibes.includes(v.id))){
        check();
        const matched=await matchVibe(source,row,await describeItem(row.data),targets);
        if(!matched.changed){if(index&&!matchesIndex(matched.data,index))summaries.push(vibeSummary(matched.data));continue;}
        if(!matched.base&&targets.length>=128)throw Error('目标 Vibe 库已满');
        await stage(matched.data,matched.base);
        const at=targets.findIndex(v=>v.item.id===matched.data.id);
        const scanned=await describeItem(matched.data);
        if(at<0)targets.push(scanned);else targets[at]=scanned;
        summaries.push(vibeSummary(matched.data));
    }
    const ready=await compareSnapshot(source,input,indexed,targets,describeItem);
    for(const row of ready.profiles.filter(p=>choice.profiles.includes(p.index))){
        if(!row.changed)continue;
        const content=comparable(row.value);
        if(indexed.byContent.has(JSON.stringify(content)))continue;
        if(row.dependencies.length)throw Error('依赖尚未确认，配置未写入');
        const value={...row.value,id:randomId()};
        let n=2;while(indexed.byName.has(value.name))value.name=`${row.value.name} (${n++})`;
        indexed.add(value,content);added.push(value);
    }
    check();await commit(added,summaries);
    return {profiles:added.length,vibes:summaries.length};
}
