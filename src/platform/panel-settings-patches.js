import {applyConfigPatch} from '../prompts/prompt-patches.js';

// Structural equality matching JSON serialization semantics (ignoring undefined object keys).
function jsonValueEqual(a,b){
    if(Object.is(a,b))return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
    if(Array.isArray(a)!==Array.isArray(b))return false;
    if(Array.isArray(a)){
        if(a.length!==b.length)return false;
        for(let i=0;i<a.length;i++)if(!jsonValueEqual(a[i]===undefined?null:a[i],b[i]===undefined?null:b[i]))return false;
        return true;
    }
    const keysA=Object.keys(a).filter(key=>a[key]!==undefined);
    const keysB=Object.keys(b).filter(key=>b[key]!==undefined);
    if(keysA.length!==keysB.length)return false;
    for(const key of keysA)if(!Object.hasOwn(b,key)||!jsonValueEqual(a[key],b[key]))return false;
    return true;
}

export const isIdArray=value=>Array.isArray(value)&&value.every(item=>item&&typeof item==='object'&&typeof item.id==='string'&&Boolean(item.id));

// Three-way reconciliation for ID-keyed arrays (e.g. profiles): preserves local
// ordering and local field edits while retaining remote additions and disjoint
// remote field edits on surviving items.
export function reconcileIdArray(base,remote,local){
    const baseById=new Map(base.map(item=>[item.id,item]));
    const remoteById=new Map(remote.map(item=>[item.id,item]));
    const merged=[],seen=new Set();
    for(const localItem of local){
        const id=localItem.id;
        seen.add(id);
        const baseItem=baseById.get(id),remoteItem=remoteById.get(id);
        if(baseItem&&remoteItem){
            const itemPatch=panelSettingsPatch(baseItem,localItem);
            merged.push(itemPatch.length?applyConfigPatch(remoteItem,itemPatch):structuredClone(remoteItem));
        }else if(baseItem&&!remoteItem){
            // Remote deleted this item: keep only if local actually modified it.
            if(!jsonValueEqual(baseItem,localItem))merged.push(structuredClone(localItem));
        }else if(remoteItem){
            merged.push(structuredClone(localItem));
        }else{
            merged.push(structuredClone(localItem));
        }
    }
    // Retain items newly added on the remote side (absent from base and local).
    for(const remoteItem of remote){
        if(!baseById.has(remoteItem.id)&&!seen.has(remoteItem.id))merged.push(structuredClone(remoteItem));
    }
    return merged;
}

// Stable profile/binding arrays can be patched by index only while their ID order is unchanged.
export function panelSettingsPatch(before,after,path=[]){
    if(jsonValueEqual(before,after))return [];
    const arrays=Array.isArray(before)&&Array.isArray(after)&&before.length===after.length&&before.every((value,i)=>value?.id&&value.id===after[i]?.id);
    const objects=before&&after&&typeof before==='object'&&typeof after==='object'&&!Array.isArray(before)&&!Array.isArray(after);
    if(objects||arrays)return [...new Set([...Object.keys(before),...Object.keys(after)])].flatMap(key=>panelSettingsPatch(before[key],after[key],[...path,key]));
    return [{path,value:after===undefined?undefined:structuredClone(after)}];
}
