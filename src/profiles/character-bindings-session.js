import {imageMessageId,snapshotField} from '../chat/message-fields.js';
import {imageBlockIdentity} from '../prompts/image-layout.js';
import {bindingIdentity,contextIdentity,ownerIdentity,activeBindings,bindingRoster,bindingSwitchKey,switchField,validateBindingArchive,BINDING_NAMESPACE} from './character-bindings.js';
import {bindingReferences,resolveBindingPrompt} from '../prompts/character-binding-prompt.js';
import {randomId,sha256Sync} from '../platform/browser-crypto.js';

export const snapshotSlot=(swipe,block)=>JSON.stringify([swipe,block.bodyIndex,sha256Sync(imageBlockIdentity(block))]);
export function createCharacterBindingsSession({context,persona,storage,mode,models,management,chatSettings}){
    let loaded=null,loading=null,epoch=0,failure=null;
    const pending=new WeakMap(),unconfirmed=new WeakMap();
    const identity=()=>bindingIdentity(context(),persona());
    const key=()=>contextIdentity(identity())+(management?management.host.scope():'');
    function current(){if(!loaded||loaded.key!==key())throw Error('角色绑定尚未加载或聊天已切换，请打开角色绑定页重载');if(management){const c=context(),native=(c.characters?.[c.characterId]?.data?.extensions?.ika_t2i??c.characters?.[c.characterId]?.data?.extensions?.meow_t2i)?.ownerId,card=loaded.entries.find(e=>e.archive.owner.type==='card');if(native&&card?.archive.owner.ownerId!==native)throw Error('角色卡所属身份已改变，请重新准备绑定');}return loaded;}
    function assertKey(expected){if(key()!==expected)throw Error('聊天、角色卡或用户设定已切换，请重试');}
    function rows(){return activeBindings(current().entries.map(e=>e.archive),current().effectiveMetadata??context().chatMetadata);}
    async function load({fresh=false}={}){
        const captured=identity(),capturedKey=contextIdentity(captured)+(management?management.host.scope():'');
        if(!fresh&&loaded?.key===capturedKey){
            const existing=loaded,token=epoch;
            try{
                if(chatSettings?.effectiveMetadata){
                    const nextMeta=await chatSettings.effectiveMetadata(existing.entries);
                    if(loaded===existing&&epoch===token)existing.effectiveMetadata=nextMeta;
                }
                return current();
            }catch(error){
                if(loaded===existing&&epoch===token)loaded=null;
                throw error;
            }
        }
        if(!fresh&&loading?.key===capturedKey)return loading.promise;
        loaded=null;failure=null;const token=++epoch;
        const promise=Promise.all(captured.owners.map(owner=>management?management.open({type:owner.type,locator:owner.stableKey,name:owner.label},{fresh}):storage.load(owner))).then(async entries=>{
            assertKey(capturedKey);if(epoch!==token)throw Error('角色绑定加载已过期');
            const effectiveMetadata=await chatSettings?.effectiveMetadata?.(entries);assertKey(capturedKey);if(epoch!==token)throw Error('角色绑定加载已过期');
            loaded={key:capturedKey,identity:captured,entries,effectiveMetadata};return current();
        }).catch(error=>{if(epoch===token)failure=error;throw error;}).finally(()=>{if(loading?.promise===promise)loading=null;});
        loading={key:capturedKey,promise};return promise;
    }
    function bindingMode(){return mode()?.version===2&&mode().mode==='builtin'&&mode().tagMode==='binding'&&mode().enabledById?.tags!==false;}
    const api={
        identity,current,rows,load,management,chatSettings,state:()=>loading?'loading':loaded&&loaded.key===key()?'ready':failure?'error':'idle',isLoading:()=>!!loading,
        invalidate(){epoch++;loaded=null;loading=null;failure=null;},
        roster(){if(!bindingMode())return '';return bindingRoster(rows());},
        async prepare({verify=true,fresh=false}={}){
            if(!bindingMode())return;
            await management?.awaitConfirmed?.(identity().owners.map(owner=>({type:owner.type,locator:owner.stableKey})));
            await load({fresh});
            chatSettings?.assertCurrentConfirmed();
            if(verify&&management)await management.verifySources(current().entries);
            if(current().entries.some(e=>e.legacyChanged))throw Error('旧版角色资料已改变，绑定生成已停止，请从完整备份核对 v1 与 v2 资料');
            if(current().identity.unsupported)throw Error('角色绑定第一阶段不支持群聊');
            if(models().some(m=>!/^nai-diffusion-[45](?:-|$)/.test(m)))throw Error('绑定模式不支持 V3，请更换全部候选及彩蛋配置或切回完整 Tag 模式');
        },
        async saveArchive(archive){
            const state=current(),expected=state.key,index=state.entries.findIndex(e=>ownerIdentity(e.archive.owner)===ownerIdentity(archive.owner));
            if(index<0)throw Error('档案不属于当前身份');validateBindingArchive(archive,state.entries[index].archive.owner);
            const previous=state.entries[index].archive;
            if(archive.nextSequence<previous.nextSequence)throw Error('不能回退角色 ID 分配序列');
            for(const old of previous.bindings){const next=archive.bindings.find(b=>b.uuid===old.uuid);if(!next||next.shortId!==old.shortId||next.revision<old.revision)throw Error('不能删除或重分配历史角色身份，请归档');}
            for(const next of archive.bindings)if(!previous.bindings.some(b=>b.uuid===next.uuid)&&Number(next.shortId.slice(1))<previous.nextSequence)throw Error('不能复用历史短 ID');
            const saved=management?await management.save(state.entries[index],archive):await storage.save(archive,state.entries[index].hash);assertKey(expected);state.entries[index]=saved;return saved.archive;
        },
        async saveSwitches(values,scope){
            const state=current(),expected=state.key;
            if(scope==='global'){
                for(const entry of [...state.entries]){
                    const next=structuredClone(entry.archive);let changed=false;
                    for(const b of next.bindings){const value=values[bindingSwitchKey(next.owner,b)];if(typeof value==='boolean'&&value!==b.defaultEnabled){b.defaultEnabled=value;b.revision++;changed=true;}}
                    if(changed)await api.saveArchive(next);
                }
            }else if(chatSettings){
                const saved=await chatSettings.confirmCurrentOverrides(state.entries,values);assertKey(expected);
                if(loaded===state&&saved?.settings)state.effectiveMetadata={extensions:{[BINDING_NAMESPACE]:saved.settings}};
            }else{
                const host=context();if(!state.identity.chat||typeof host.saveMetadataDebounced!=='function'||typeof host.saveMetadata!=='function'||!host.chatMetadata)throw Error('当前宿主或聊天不支持保存开关覆盖');
                const previous=structuredClone(host.chatMetadata[switchField(host.chatMetadata)]),next={schemaVersion:1,values:{...(previous?.values||{})}};
                for(const row of rows()){
                    const k=bindingSwitchKey(row.owner,row),v=values[k];
                    if(v==='inherit')delete next.values[k];else if(typeof v==='boolean')next.values[k]=v;
                }
                host.chatMetadata[switchField(host.chatMetadata)]=next;
                try{await host.saveMetadataDebounced();assertKey(expected);if(await host.saveMetadata()===false)throw Error('聊天元数据保存失败');assertKey(expected);}catch(error){if(previous===undefined)delete host.chatMetadata[switchField(host.chatMetadata)];else host.chatMetadata[switchField(host.chatMetadata)]=previous;throw error;}
            }
        },
        async accept(message,block,{reassociate=false,sourceBlock=block,frozenBindings}={}){
            if(!bindingReferences(block.prompt).length)return null;
            const swipe=message.swipe_id??0,slot=snapshotSlot(swipe,block),ref=message[snapshotField(message,slot)]?.[slot];
            const jobs=pending.get(message)||new Map();pending.set(message,jobs);if(jobs.has(slot))return jobs.get(slot);
            if(ref&&!reassociate&&ref.prefixHash===sha256Sync(message.mes.slice(0,sourceBlock.start))){
                if(chatSettings&&unconfirmed.get(message)?.has(slot)){
                    await chatSettings.confirmMessage(message,slot,ref);
                    unconfirmed.get(message)?.delete(slot);
                }
                return ref.ref;
            }
            if(!bindingMode())throw Error('含绑定 ID 的 Tag 需要内置角色绑定模式，请编辑本次 Tag');
            const expectedText=message.mes,expectedKey=key();
            const promise=(async()=>{
                await api.prepare({verify:!frozenBindings});assertKey(expectedKey);const captured=expectedKey;
                if(frozenBindings?.some(b=>!current().entries.some(e=>ownerIdentity(e.archive.owner)===ownerIdentity(b.owner))))throw Error('角色归属已切换，不能使用旧名单');
                const resolved=resolveBindingPrompt(block.prompt,'nai-diffusion-5-full',frozenBindings??rows());
                if(!imageMessageId(message))message.ika_image_id=randomId();
                const snapshot={schemaVersion:1,prompt:block.prompt,bindings:resolved.used,models:[...models()],identity:identity(),messageId:imageMessageId(message),swipe,bodyIndex:block.bodyIndex};
                const savedRef=await storage.writeSnapshot(snapshot);assertKey(captured);
                if((message.swipe_id??0)!==swipe||message.mes.slice(0,sourceBlock.start+sourceBlock.raw.length)!==expectedText.slice(0,sourceBlock.start+sourceBlock.raw.length)||!context().chat.includes(message)||message.mes.slice(sourceBlock.start,sourceBlock.start+sourceBlock.raw.length)!==sourceBlock.raw)throw Error('消息、Tag 或分支已切换，未关联绑定快照');
                const field=snapshotField(message,slot);
                (message[field]??={})[slot]={ref:savedRef,prefixHash:sha256Sync(expectedText.slice(0,sourceBlock.start))};
                if(chatSettings){
                    const uncertain=unconfirmed.get(message)||new Set();unconfirmed.set(message,uncertain);uncertain.add(slot);
                    try{await context().saveChat();}catch{/* Read-back verifies swallowed or uncertain host saves. */}
                    await chatSettings.confirmMessage(message,slot,message[field][slot]);uncertain.delete(slot);
                }else try{await context().saveChat();}catch(error){if(ref)message[field][slot]=ref;else delete message[field][slot];throw error;}
                return savedRef;
            })().finally(()=>jobs.delete(slot));jobs.set(slot,promise);return promise;
        },
        async resolve(message,block){
            if(!bindingReferences(block.prompt).length)return undefined;
            const captured=key(),slot=snapshotSlot(message.swipe_id??0,block),ref=message[snapshotField(message,slot)]?.[slot];
            if(!ref||ref.prefixHash!==sha256Sync(message.mes.slice(0,block.start)))throw Error('历史绑定不可还原：此 Tag 没有快照。请编辑该 Tag 或恢复相应资料');
            if(unconfirmed.get(message)?.has(slot)){await chatSettings.confirmMessage(message,slot,ref);unconfirmed.get(message).delete(slot);}
            const snapshot=await storage.readSnapshot(ref.ref);assertKey(captured);
            if(snapshot.schemaVersion!==1||snapshot.prompt!==block.prompt||snapshot.messageId!==imageMessageId(message)||snapshot.swipe!==(message.swipe_id??0)||snapshot.bodyIndex!==block.bodyIndex||!Array.isArray(snapshot.bindings))throw Error('历史绑定快照与当前 Tag 不匹配，请编辑该 Tag 或恢复相应资料');
            return snapshot.bindings.map(b=>({...b,enabled:true,archived:false}));
        },
        // The immutable message snapshot proves identity; only confirmed current archives supply content.
        async resolveLatest(message,block){
            const captured=key(),text=message.mes,swipe=message.swipe_id??0;
            if(!bindingMode())throw Error('含绑定 ID 的 Tag 需要内置角色绑定模式');
            const frozen=await api.resolve(message,block);assertKey(captured);
            if(!frozen)return undefined;
            await api.prepare({fresh:true});assertKey(captured);
            if(message.mes!==text||(message.swipe_id??0)!==swipe||!context().chat.includes(message)||message.mes.slice(block.start,block.start+block.raw.length)!==block.raw)throw Error('消息、Tag 或分支已切换，请重试');
            const latest=rows();
            const verified=frozen.map(old=>{
                const row=latest.find(b=>ownerIdentity(b.owner)===ownerIdentity(old.owner)&&b.uuid===old.uuid&&b.shortId===old.shortId);
                if(!row||!row.enabled||row.archived)throw Error('历史绑定身份无法验证或已停用，请到角色／聊天管理恢复相应资料');
                return structuredClone(row);
            });
            // Also reject incomplete snapshots instead of filling missing identities from short IDs.
            resolveBindingPrompt(block.prompt,'nai-diffusion-5-full',verified);
            return verified;
        },
        async settled(message,block){const slot=snapshotSlot(message.swipe_id??0,block),job=pending.get(message)?.get(slot);if(job)await job;if(unconfirmed.get(message)?.has(slot)){await chatSettings.confirmMessage(message,slot,message[snapshotField(message,slot)]?.[slot]);unconfirmed.get(message).delete(slot);}},
    };
    return api;
}
