import {panelSettingsPatch as configPatch,isIdArray,reconcileIdArray} from '../platform/panel-settings-patches.js';
import {applyConfigPatch} from '../prompts/prompt-patches.js';
import {createPromptAutosave} from './prompt-autosave.js';
const liveFields=new Set(['promptConfig','startTag','endTag','pattern','imageArchive','vibeLibrary']);
const snapshot=settings=>Object.fromEntries(Object.entries(settings).filter(([key])=>!liveFields.has(key)).map(([key,value])=>[key,structuredClone(value)]));
function reconcile(target,next,isRoot=true){
    if(Array.isArray(target)&&Array.isArray(next)){
        const old=[...target];target.splice(0,target.length,...next.map((value,i)=>{const existing=value?.id?old.find(item=>item?.id===value.id):old[i];return existing&&value&&typeof existing==='object'&&typeof value==='object'?reconcile(existing,value,false):structuredClone(value);}));return target;
    }
    for(const key of Object.keys(target))if(!Object.hasOwn(next,key)&&(!isRoot||!liveFields.has(key)))delete target[key];
    for(const [key,value] of Object.entries(next)){
        if(value&&target[key]&&typeof value==='object'&&typeof target[key]==='object'&&Array.isArray(value)===Array.isArray(target[key]))reconcile(target[key],value,false);else target[key]=structuredClone(value);
    }return target;
}
// Editable settings stay in this view; runtime switches only after host read-back confirmation.
export function createSettingsPanelSession({settings,persist,onState=()=>{}}){
    let disposed=false;const notify=(phase,error)=>{if(!disposed)onState({phase,error});};
    let confirmed=snapshot(settings),failure=null,failedPatch=null;const view=structuredClone(confirmed);
    for(const key of liveFields)Object.defineProperty(view,key,{enumerable:true,get:()=>settings[key]});
    const synchronize=remote=>{const local=configPatch(confirmed,snapshot(view));confirmed=structuredClone(remote);reconcile(view,applyConfigPatch(remote,local));};
    let pendingBatch=null;
    const settleBatch=(error)=>{
        const current=pendingBatch;
        if(!current)return;
        pendingBatch=null;
        if(error)current.reject(error);else current.resolve();
    };
    const autosave=createPromptAutosave({delay:150,maxWait:500,onError:error=>{if(failure!==error){failure=error;notify('error',error);}},run:async()=>{
        const submitted=snapshot(view);
        let base=structuredClone(confirmed),patch=configPatch(base,submitted);
        // Returning to the original choice can follow a write whose read-back failed.
        // Verify the inverse patch before reporting that this draft is saved.
        const reverting=!patch.length&&failedPatch;
        if(reverting){
            base=applyConfigPatch(base,failedPatch);
            patch=configPatch(base,submitted);
        }
        if(!patch.length){settleBatch();return;}
        notify('pending');
        try{await persist(patch,base);const pending=configPatch(submitted,snapshot(view));confirmed=snapshot(settings);reconcile(view,applyConfigPatch(confirmed,pending));failure=null;failedPatch=null;notify('confirmed');settleBatch();}
        catch(error){if(!reverting)failedPatch=patch;failure=error;notify('error',error);settleBatch(error);throw error;}
    }});
    return {view,request(){if(!pendingBatch){let resolve,reject;const promise=new Promise((res,rej)=>{resolve=res;reject=rej;});promise.catch(()=>{});pendingBatch={promise,resolve,reject};}autosave.schedule();return pendingBatch.promise;},flush:autosave.flush,retry:autosave.retry,canResolveConflict:()=>!!failure?.latest,async resolveConflict(){
        if(!failure?.latest)throw Error('没有可处理的并发冲突');
        const currentView=snapshot(view),latest={...confirmed,...snapshot(failure.latest)},patch=configPatch(confirmed,currentView);
        const reconciledKeys=new Set(),scalarPatch=[];
        let next=structuredClone(latest);
        for(const change of patch){
            const rootKey=change.path[0];
            if(rootKey&&isIdArray(confirmed[rootKey])&&isIdArray(latest[rootKey])&&isIdArray(currentView[rootKey])){
                if(!reconciledKeys.has(rootKey)){
                    reconciledKeys.add(rootKey);
                    next[rootKey]=reconcileIdArray(confirmed[rootKey],latest[rootKey],currentView[rootKey]);
                }
                continue;
            }
            let before=confirmed,remote=latest;
            for(const key of change.path){
                if(Array.isArray(before)&&(!Array.isArray(remote)||before.length!==remote.length||before.some((item,i)=>item?.id!==remote[i]?.id)))throw Error('列表结构已变化，草稿保留；请先处理其他页面中的列表调整');
                before=before?.[key];remote=remote?.[key];
            }
            scalarPatch.push(change);
        }
        next=applyConfigPatch(next,scalarPatch);
        if(reconciledKeys.has('profiles')&&Array.isArray(next.profiles)&&next.profiles.length){
            const activeId=currentView.profiles?.[currentView.active]?.id;
            const activeIdx=activeId?next.profiles.findIndex(item=>item.id===activeId):-1;
            if(activeIdx>=0)next.active=activeIdx;
            else next.active=Math.max(0,Math.min(next.active??0,next.profiles.length-1));
        }
        confirmed=latest;reconcile(view,next);failure=null;failedPatch=null;await autosave.retry();
    },mergePreviews(profileId){
        for(const remote of settings.profiles||[]){if(profileId&&remote.id!==profileId)continue;
            for(const collection of [confirmed.profiles,view.profiles]){const target=collection?.find(p=>p.id===remote.id);if(!target)continue;if(remote.preview)target.preview=structuredClone(remote.preview);else delete target.preview;}
        }
    },refresh(){synchronize(snapshot(settings));},hasPending:()=>autosave.hasPending(),hasFailure:()=>!!failure,dispose(){disposed=true;settleBatch();autosave.dispose();}};
}
