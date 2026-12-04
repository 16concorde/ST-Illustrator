import {uiNode as node} from './dom.js';
import {createVibeEncodingView} from './vibe-encoding-view.js';

export function renderVibesTab({
    body,settings,memory,panelSession,state,
    section,field,action,safe,showPreparedFile,
    fieldsLifecycle,disposeSubFields,
    epoch,getRenderEpoch,render,getPageFlush,setPageFlush,setPageDispose,
    directKeyStatus,findVibeEncoding,encodeVibe,retryVibeSave,getVibeSaveState,
    listVibes,getVibePreview,importVibeFiles,exportVibeFiles,renameVibe,deleteVibe,
}){
    if(state.vibeWorkspace){
        const view=createVibeEncodingView({
            draft:memory.vibeDraft,
            settings,
            keyStatus:directKeyStatus,
            findEncoding:findVibeEncoding,
            encode:encodeVibe,
            retrySave:retryVibeSave,
            pendingSave:getVibeSaveState,
            onSaved:item=>{state.selectedVibeId=item?.id;state.vibeWorkspace=false;panelSession.refresh();render();},
            onBack:async()=>{await getPageFlush()();state.vibeWorkspace=false;render();},
        });
        body.append(view.element);
        setPageFlush(view.flush);
        setPageDispose(view.dispose);
        return;
    }

    const manage=section(body,'Vibe');
    const heading=manage.querySelector('h3');
    const headerBar=node('div',undefined,'ika-section-toolbar ika-vibe-header');
    const guide=node('a','Vibe 文档');
    guide.href='https://github.com/16concorde/Meow-Text-to-Image/blob/main/docs/VIBE.md';
    guide.target='_blank';
    guide.rel='noopener';
    headerBar.append(heading,guide);
    manage.prepend(headerBar);

    const upload=node('input');
    upload.type='file';
    upload.accept='.zip,.naiv4vibe,.naiv4vibeBundle,.json,image/png,image/jpeg,image/webp';
    upload.multiple=true;
    upload.hidden=true;
    upload.dataset.miaoVibeImport=upload.dataset.ikaVibeImport='true';
    manage.append(upload);

    const actions=node('div',undefined,'ika-actions');
    manage.append(actions);
    manage.append(node('p','支持多选文件或导入 ZIP；可勾选多个 Vibe 打包导出。','ika-muted'));
    const status=node('p',getVibeSaveState()?'保存尚未确认，请检查保存结果':'','ika-muted');
    status.setAttribute('role','status');
    manage.append(status);

    const exportReady=node('div',undefined,'ika-prompt-export-ready');
    exportReady.hidden=true;
    manage.append(exportReady);
    const list=node('div',undefined,'ika-vibe-list');
    manage.append(list);

    let revision=0;
    const vibeListDrafts=[],vibeNameDrafts=[];
    const flushNameDrafts=async()=>{for(const draft of [...vibeNameDrafts])await draft.flush();};
    const refresh=async(fresh=false)=>{
        const current=++revision,scrollTop=list.querySelector('[data-scroll-key]')?.scrollTop||0;
        disposeSubFields(vibeListDrafts);
        vibeNameDrafts.length=0;
        list.replaceChildren(node('p','读取中…','ika-muted'));
        try{
            const items=await listVibes();
            if(current!==revision||epoch!==getRenderEpoch())return;
            list.replaceChildren();
            const draftStart=fieldsLifecycle.length;
            for(const id of state.vibeSelection)if(!items.some(item=>item.id===id))state.vibeSelection.delete(id);
            if(!items.length)list.append(node('p','暂无 Vibe','ika-muted'));

            if(state.batchVibes){
                const batch=node('div',undefined,'ika-profile-export ika-vibe-export');
                const toolbar=node('div',undefined,'ika-actions');
                const choices=node('div',undefined,'ika-profile-export-choices');
                choices.dataset.scrollKey='vibe-export';
                const count=node('span',undefined,'ika-selection-count'),checks=[];
                count.setAttribute('role','status');
                batch.append(count,toolbar,choices);
                list.append(batch);
                const update=()=>{
                    count.textContent=`已选 ${state.vibeSelection.size} / ${items.length} 个 Vibe`;
                    download.disabled=!state.vibeSelection.size||state.vibeTransferBusy;
                    for(const check of checks)check.closest('label').dataset.selected=String(check.checked);
                };
                action(toolbar,'全选',()=>{for(const item of items)state.vibeSelection.add(item.id);for(const check of checks)check.checked=true;update();});
                action(toolbar,'取消全选',()=>{state.vibeSelection.clear();for(const check of checks)check.checked=false;update();});
                const download=action(toolbar,'导出选中 Vibe',async()=>{
                    if(state.vibeTransferBusy)return;
                    const ids=items.filter(item=>state.vibeSelection.has(item.id)).map(item=>item.id);
                    state.vibeTransferBusy=true;status.textContent='正在打包 Vibe…';exportReady.hidden=true;importButton.disabled=true;
                    try{showPreparedFile(exportReady,await exportVibeFiles(ids));status.textContent=`已打包 ${ids.length} 个 Vibe`;}
                    catch(error){status.textContent=error.message;throw error;}
                    finally{state.vibeTransferBusy=false;importButton.disabled=false;if(epoch!==getRenderEpoch()&&state.activeTab==='vibes')render();else await refresh();}
                },{primary:true});
                for(const item of items){
                    const label=node('label',undefined,'ika-switch-row'),check=node('input');
                    check.type='checkbox';check.checked=state.vibeSelection.has(item.id);
                    check.setAttribute('aria-label','勾选 Vibe '+item.name);
                    check.onchange=()=>{if(check.checked)state.vibeSelection.add(item.id);else state.vibeSelection.delete(item.id);update();};
                    label.append(check,node('span',item.name));choices.append(label);checks.push(check);
                }
                update();choices.scrollTop=scrollTop;
            }

            if(items.length){
                if(!items.some(item=>item.id===state.selectedVibeId))state.selectedVibeId=items[0].id;
                const selectedItem=items.find(entry=>entry.id===state.selectedVibeId);
                const card=node('section',undefined,'ika-vibe-item ika-vibe-workspace');
                const preview=node('div',undefined,'ika-vibe-preview');
                const meta=node('div',undefined,'ika-vibe-meta');
                card.append(preview,meta);
                list.append(card);

                const selector=field(meta,'当前 Vibe',state.selectedVibeId,async value=>{
                    try{await flushNameDrafts();}
                    catch(error){selector.value=state.selectedVibeId;throw error;}
                    state.selectedVibeId=value;
                    await refresh();
                },{options:items.map(item=>[item.id,item.name])});

                let item=selectedItem;
                try{item=await getVibePreview(item.id,{fresh});panelSession.refresh();}
                catch(error){status.textContent='预览读取失败，可重试／查证：'+error.message;}
                if(current!==revision||epoch!==getRenderEpoch())return;

                preview.dataset.state=item.hasImage?'image':item.variants.length?'encoding-only':'empty';
                const placeholder=node('span',item.variants.length&&!item.hasImage?'仅编码，无预览':item.hasImage?'预览不可用':'无原图与当前模型编码','ika-vibe-placeholder');
                const imageIcon=node('i',undefined,'fa-solid fa-image');
                imageIcon.setAttribute('aria-hidden','true');
                placeholder.prepend(imageIcon);
                preview.append(placeholder);
                if(item.thumbnail){
                    const image=node('img');
                    image.alt=item.name;image.loading='lazy';
                    image.onload=()=>placeholder.hidden=true;
                    image.onerror=()=>{image.remove();placeholder.hidden=false;};
                    image.src=item.thumbnail;
                    preview.append(image);
                }

                const nameDraftStart=fieldsLifecycle.length;
                field(meta,'名称',item.name,async value=>{if(!value.trim())throw Error('Vibe 名称不可为空');await renameVibe({id:item.id,name:value});panelSession.refresh();});
                vibeNameDrafts.push(...fieldsLifecycle.slice(nameDraftStart));

                const tags=node('div',undefined,'ika-vibe-tags');
                if(item.variants.length){
                    for(const v of item.variants)tags.append(node('span',`${v.model} · ${v.information}`,'ika-vibe-tag'));
                }else{
                    tags.append(node('span','尚未编码','ika-muted'));
                }
                meta.append(tags);

                const cardActions=node('div',undefined,'ika-actions ika-vibe-card-actions');
                meta.append(cardActions);
                const del=action(cardActions,'删除 Vibe',async()=>{if(await deleteVibe(item.id))await refresh();},{press:true});
                del.classList.add('ika-danger');
            }
            vibeListDrafts.push(...fieldsLifecycle.slice(draftStart));
        }catch(error){
            if(current===revision&&epoch===getRenderEpoch())list.replaceChildren(node('p',error.message,'ika-muted'));
        }
    };

    upload.onchange=safe(async()=>{
        const files=Array.from(upload.files||[]);upload.value='';
        if(!files.length||state.vibeTransferBusy)return;
        state.vibeTransferBusy=true;importButton.disabled=true;status.textContent='正在导入 Vibe…';
        try{
            const imported=await importVibeFiles(files,{intent:'finished'});
            if(imported?.length)state.selectedVibeId=imported.at(-1).id;
            status.textContent=`已导入 ${imported.length} 个 Vibe`;
        }catch(error){
            status.textContent=error.message;recovery.hidden=!getVibeSaveState();throw error;
        }finally{
            state.vibeTransferBusy=false;importButton.disabled=false;
            if(epoch!==getRenderEpoch()&&state.activeTab==='vibes')render();else await refresh();
        }
    });

    const importButton=action(actions,'导入 Vibe',()=>upload.click(),{primary:true});
    importButton.disabled=state.vibeTransferBusy;
    action(actions,'Vibe 编码',()=>{state.vibeWorkspace=true;render();});
    const recovery=action(manage,'检查保存结果',async()=>{
        await retryVibeSave();panelSession.refresh();recovery.hidden=!getVibeSaveState();status.textContent='保存已确认';await refresh();
    });
    recovery.hidden=!getVibeSaveState();
    const batchButton=action(actions,state.batchVibes?'完成多选':'批量导出 Vibe',async()=>{
        state.batchVibes=!state.batchVibes;batchButton.textContent=state.batchVibes?'完成多选':'批量导出 Vibe';await refresh();
    });
    action(actions,'刷新列表',()=>refresh(true));
    void refresh();
}
