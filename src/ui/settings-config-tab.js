import {uiNode as node} from './dom.js';
import {bindButtonPress} from './button-press.js';
import {defaultFontAwesomeIcon,fontAwesomeElement} from './fontawesome-icons.js';
import {readPromptFiles} from '../prompts/prompt-files.js';
import {reconcileProfileSelection} from '../profiles/profile-selection.js';
import {ensureProfileIds,moveProfile,planProfileRemoval} from '../profiles/profile-previews.js';
import {sizePresets,defaults,normalizeProfile,supportsVarietyBoost,supportsGuidanceRescale} from '../core/core.js';
import {selectableModelOptions,isV5Model} from '../core/novelai-models.js';
import {vibeModelKeys} from '../vibe/vibe.js';
import {novelAIPresets,resolvePresetId} from '../novelai/novelai-presets.js';

const PRESET_NAMES={
    standard:'Standard',
    light:'Light',
    heavy:'Heavy',
    furryFocus:'Furry Focus',
    humanFocus:'Human Focus',
    none:'None',
};

const SAMPLER_OPTIONS=[
    ['k_euler_ancestral','Euler Ancestral'],
    ['k_euler','Euler'],
    ['k_dpmpp_2m','DPM++ 2M'],
    ['k_dpmpp_2s_ancestral','DPM++ 2S Ancestral'],
    ['k_dpmpp_sde','DPM++ SDE'],
];

const SCHEDULER_OPTIONS=[
    ['karras','Karras'],
    ['native','Native'],
    ['exponential','Exponential'],
    ['polyexponential','Polyexponential'],
];

function bindProfileOrderDrag(list,onMove){
    let drag=null,target=null,frame=0;
    function preview(){
        cancelAnimationFrame(frame);
        const bounds=list.getBoundingClientRect();
        const {x,y,source}=drag;
        const inside=x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom;
        const rows=[...list.children];
        const next=inside?(rows.find(row=>y<=row.getBoundingClientRect().bottom)||rows.at(-1)):null;
        if(target)delete target.dataset.dropEdge;
        target=next;
        if(target&&target!==source)target.dataset.dropEdge=rows.indexOf(target)<rows.indexOf(source)?'before':'after';
        const scroll=inside?(y<bounds.top+24?-8:y>bounds.bottom-24?8:0):0;
        if(scroll){
            const previous=list.scrollTop;
            list.scrollTop+=scroll;
            if(previous!==list.scrollTop)frame=requestAnimationFrame(preview);
        }
    }
    function finish(event){
        if(event.pointerId!==drag?.pointerId)return;
        const {source}=drag;
        if(event.type==='pointerup'){drag.x=event.clientX;drag.y=event.clientY;preview();}
        const destination=target;
        cancelAnimationFrame(frame);
        delete source.dataset.dragging;
        if(target)delete target.dataset.dropEdge;
        drag=target=null;
        if(event.type==='pointerup'&&destination&&destination!==source)onMove(source.dataset.profileId,destination.dataset.profileId);
    }
    list.onpointerdown=event=>{
        const handle=event.target.closest('.ika-order-handle');
        if(!handle||drag||event.button!==0||!event.isPrimary)return;
        const source=handle.closest('.ika-order-row');
        list.setPointerCapture(event.pointerId);
        source.dataset.dragging='true';
        drag={source,pointerId:event.pointerId,x:event.clientX,y:event.clientY};
    };
    list.onpointermove=event=>{
        if(event.pointerId!==drag?.pointerId)return;
        drag.x=event.clientX;drag.y=event.clientY;preview();
    };
    list.onpointerup=list.onpointercancel=list.onlostpointercapture=finish;
}

export function renderConfigTab({
    body,root,settings,memory,state,p,previousImages,
    section,field,fieldHint,action,safe,showPreparedFile,
    save,persistSettings,render,onError,
    fieldsLifecycle,disposeSubFields,
    epoch,getRenderEpoch,getPageFlush,setCommitPage,setPaintPreviews,
    confirmDeleteProfiles,exportPromptFile,
    refreshProfilePreview,getPreviewState,openImage,bindImage,listVibes,
}){
    let profileVibesEpoch=0;
    const profileVibesDrafts=[];

    async function profileVibes(parent,profile){
        const request=++profileVibesEpoch;
        disposeSubFields(profileVibesDrafts);
        parent.replaceChildren(node('p','读取中…','ika-muted'));
        try{
            const items=await listVibes();
            if(request!==profileVibesEpoch||epoch!==getRenderEpoch()||!parent.isConnected)return;
            parent.replaceChildren();
            if(!items.length){parent.append(node('p','暂无 Vibe','ika-muted'));return;}
            const start=fieldsLifecycle.length;
            for(const item of items){
                const row=node('div',undefined,'ika-vibe-choice');
                const label=node('label',undefined,'ika-switch-row');
                const check=node('input');
                check.type='checkbox';
                const variants=item.variants.filter(v=>v.model===vibeModelKeys[profile.model]);
                const binding=(profile.vibes||[]).find(v=>v.id===item.id);
                row.dataset.selected=String(!!binding);
                check.checked=!!binding;
                check.disabled=(!variants.length&&!binding)||(!binding&&profile.vibeMode!=='random'&&(profile.vibes||[]).length>=4);
                check.onchange=()=>{
                    profile.vibes??=[];
                    if(check.checked&&profile.vibeMode!=='random'&&profile.vibes.length>=4){
                        check.checked=false;
                        onError(Error('最多同时启用 4 个 Vibe'));
                        return;
                    }
                    if(check.checked)profile.vibes.push({id:item.id,key:variants[0].key,strength:0.6});
                    else profile.vibes=profile.vibes.filter(v=>v.id!==item.id);
                    save();
                    void profileVibes(parent,profile);
                };
                label.append(node('span',item.name),check);
                row.append(label);
                if(binding){
                    const grid=node('div',undefined,'ika-param-grid');
                    row.append(grid);
                    const options=variants.map(v=>[v.key,`信息提取 ${v.information}`]);
                    if(!variants.some(v=>v.key===binding.key))options.unshift([binding.key,'编码不匹配，请重新选择']);
                    field(grid,'编码',binding.key,v=>{binding.key=v;save();},{options});
                    const strength=field(grid,'参考强度',binding.strength,v=>{binding.strength=v;save();},{type:'number'});
                    strength.min='0';strength.max='1';strength.step='0.05';
                }
                if(!variants.length)row.append(node('p','缺少当前模型编码','ika-muted'));
                parent.append(row);
            }
            profileVibesDrafts.push(...fieldsLifecycle.slice(start));
        }catch(error){
            if(request===profileVibesEpoch&&epoch===getRenderEpoch()&&parent.isConnected){
                parent.replaceChildren(node('p',error.message,'ika-muted'));
            }
        }
    }

    async function deleteProfiles(ids){
        const initial=planProfileRemoval(settings,ids);
        if(!await confirmDeleteProfiles(initial.removed))return;
        const plan=planProfileRemoval(settings,ids);
        const previous=settings.profiles,active=settings.active;
        const policy={
            profileSelectionMode:settings.profileSelectionMode,
            randomProfileIds:[...settings.randomProfileIds],
            eggProfileEnabled:settings.eggProfileEnabled,
            eggProfileId:settings.eggProfileId,
        };
        const panelBody=root.querySelector('.ika-panel-body'),wasInert=panelBody.inert;
        const locked=[...root.querySelectorAll('.ika-drawer-back,.ika-tabs>button')].map(button=>[button,button.disabled]);
        panelBody.inert=true;
        for(const [button] of locked)button.disabled=true;
        root.setAttribute('aria-busy','true');
        settings.profiles=plan.profiles;
        settings.active=plan.active;
        const warnings=reconcileProfileSelection(settings);
        try{
            await persistSettings();
            for(const id of ids)state.exportSelection.delete(id);
            render();
            for(const warning of warnings)onError(Error(warning));
        }catch(error){
            if(['unconfirmed','superseded','cancelled'].includes(error.status)){render();throw error;}
            settings.profiles=previous;settings.active=active;Object.assign(settings,policy);save();throw error;
        }finally{
            panelBody.inert=wasInert;
            for(const [button,disabled] of locked)button.disabled=disabled;
            root.removeAttribute('aria-busy');
        }
    }

    const profiles=section(body,'编辑配置');
    profiles.classList.add('ika-profile-section');
    const strategy=section(body,'配置选择');
    strategy.classList.add('ika-profile-selection');
    const selectionFields=node('div',undefined,'ika-selection-fields');
    strategy.append(selectionFields);

    const selectionMode=field(selectionFields,'选择方式',settings.profileSelectionMode,value=>{
        settings.profileSelectionMode=value;save();render();
    },{segmented:true,options:[['single','单个配置'],['random','多个随机']]});
    selectionMode.dataset.profileFocus='selection-mode';

    const multiple=settings.profileSelectionMode==='random';
    if(multiple){
        strategy.append(node('p','每张图片从已选配置中随机使用一个。','ika-muted'));
        if(settings.randomProfileIds.length<2){
            const warning=node('p','请至少选择 2 个配置；选择完成前，普通图片暂不能生成。','ika-profile-warning');
            warning.setAttribute('role','status');
            strategy.append(warning);
        }
    }

    const eggProfile=field(selectionFields,'为最后一张图（彩蛋）单独指定配置',settings.eggProfileEnabled?settings.eggProfileId:'',value=>{
        settings.eggProfileEnabled=Boolean(value);
        if(value)settings.eggProfileId=value;
        save();
    },{options:[['','不单独指定'],...settings.profiles.map(profile=>[profile.id,profile.name])]});
    eggProfile.dataset.profileFocus='egg-profile';

    const workspace=node('div',undefined,'ika-config-workspace');
    body.append(workspace);
    const prompts=section(workspace,'当前编辑：'+p.name);
    const editing=prompts.querySelector('h3');
    const actions=node('div',undefined,'ika-actions ika-profile-actions');
    profiles.append(actions);

    action(actions,'新增配置',()=>{
        let number=1;
        while(settings.profiles.some(profile=>profile.name===`新配置 ${number}`))number++;
        settings.profiles.push({...structuredClone(defaults),name:`新配置 ${number}`,vibes:[]});
        settings.active=settings.profiles.length-1;
        save();render();
    },{primary:true});
    action(actions,'复制配置',()=>{
        const copy={...normalizeProfile(structuredClone(p)),name:p.name+' · 副本'};
        delete copy.id;delete copy.preview;
        settings.profiles.push(copy);
        settings.active=settings.profiles.length-1;
        save();render();
    });
    action(actions,'删除配置',()=>deleteProfiles([p.id]),{press:true}).disabled=settings.profiles.length===1;
    action(actions,state.batchExport?'完成多选':'多选管理',()=>{state.batchExport=!state.batchExport;render();});

    const exportReady=node('div',undefined,'ika-prompt-export-ready');
    exportReady.hidden=true;
    const runExport=async selectedProfiles=>{
        exportReady.replaceChildren();exportReady.hidden=true;
        showPreparedFile(exportReady,await exportPromptFile(selectedProfiles));
    };

    if(state.batchExport){
        const batch=node('div',undefined,'ika-profile-export');
        const toolbar=node('div',undefined,'ika-actions');
        const choices=node('div',undefined,'ika-profile-export-choices');
        choices.dataset.scrollKey='profile-export';
        batch.append(toolbar,choices);
        profiles.append(batch);

        const count=node('span',undefined,'ika-selection-count'),checks=[];
        count.setAttribute('role','status');
        const update=()=>{
            const total=settings.profiles.filter(profile=>state.exportSelection.has(profile.id)).length;
            count.textContent=`已选 ${total} / ${settings.profiles.length} 个串${total===settings.profiles.length?' · 至少保留一个':''}`;
            download.disabled=total===0;
            remove.disabled=total===0||total===settings.profiles.length;
            for(const check of checks)check.closest('label').dataset.selected=String(check.checked);
        };
        action(toolbar,'全选',()=>{for(const profile of settings.profiles)state.exportSelection.add(profile.id);for(const check of checks)check.checked=true;update();});
        action(toolbar,'取消全选',()=>{state.exportSelection.clear();for(const check of checks)check.checked=false;update();});
        const download=action(toolbar,'导出选中串',()=>runExport(settings.profiles.filter(profile=>state.exportSelection.has(profile.id))),{primary:true});
        const remove=action(toolbar,'删除选中串',()=>deleteProfiles(settings.profiles.filter(profile=>state.exportSelection.has(profile.id)).map(profile=>profile.id)),{press:true});
        remove.classList.add('ika-danger');
        batch.prepend(count);
        for(const profile of settings.profiles){
            const label=node('label',undefined,'ika-switch-row'),check=node('input');
            check.type='checkbox';
            check.checked=state.exportSelection.has(profile.id);
            label.dataset.selected=String(check.checked);
            check.setAttribute('aria-label','勾选配置 '+profile.name);
            check.onchange=()=>{
                if(check.checked)state.exportSelection.add(profile.id);
                else state.exportSelection.delete(profile.id);
                label.dataset.selected=String(check.checked);
                update();
            };
            label.append(check,node('span',profile.name));
            choices.append(label);
            checks.push(check);
        }
        update();
    }

    const orderButton=action(actions,state.sortingProfiles?'完成排序':'排序',()=>{state.sortingProfiles=!state.sortingProfiles;render();});
    orderButton.setAttribute('aria-expanded',String(state.sortingProfiles));
    orderButton.setAttribute('aria-controls','ika-profile-order');
    if(state.sortingProfiles){
        const order=node('div',undefined,'ika-profile-order');
        order.dataset.scrollKey='profile-order';
        order.id='ika-profile-order';
        order.setAttribute('role','list');
        order.setAttribute('aria-label','配置排序');
        profiles.append(order);
        bindProfileOrderDrag(order,(source,target)=>safe(async()=>{
            await getPageFlush()();
            if(!order.isConnected)return;
            const from=settings.profiles.findIndex(profile=>profile.id===source);
            const to=settings.profiles.findIndex(profile=>profile.id===target);
            if(to>=0&&moveProfile(settings,source,to-from)){save();render();}
        })());
        settings.profiles.forEach((profile,index)=>{
            const row=node('div',undefined,'ika-order-row');
            row.dataset.profileId=profile.id;
            row.dataset.active=String(profile===p);
            row.setAttribute('role','listitem');
            const handle=node('span',undefined,'ika-order-handle'),grip=node('i',undefined,'fa-solid fa-grip-vertical');
            grip.setAttribute('aria-hidden','true');
            handle.title='拖动排序';
            handle.append(grip,profile.name);
            row.append(handle);
            order.append(row);
            for(const [offset,label,symbol] of [[-1,'上移','↑'],[1,'下移','↓']]){
                const control=action(row,symbol,()=>{
                    if(!moveProfile(settings,profile.id,offset))return;
                    state.pendingOrderFocus={id:profile.id,offset};
                    save();render();
                });
                control.dataset.direction=String(offset);
                control.setAttribute('aria-label',label+'配置 '+profile.name);
                control.title=label;
                control.disabled=offset<0?index===0:index===settings.profiles.length-1;
            }
        });
    }

    const samples=node('section',undefined,'ika-profile-samples');
    const sampleHeading=node('div',undefined,'ika-section-toolbar');
    sampleHeading.append(node('h3','当前配置例图'));
    const sampleActions=node('div',undefined,'ika-actions ika-sample-actions');
    sampleHeading.append(sampleActions);
    const refreshSample=node('button','刷新例图','ika-button');
    refreshSample.type='button';
    sampleActions.append(refreshSample);
    samples.append(sampleHeading);

    const enlargeSample=node('button','放大例图','ika-button');
    enlargeSample.type='button';
    enlargeSample.disabled=!p.preview?.url;
    sampleActions.append(enlargeSample);
    enlargeSample.onclick=safe(async()=>{
        if(!p.preview?.url)return;
        enlargeSample.disabled=true;
        try{await openImage(p.preview.url);}
        finally{paintPreviews();}
    });

    const gallery=node('div',undefined,'ika-sample-gallery'),views=[];
    gallery.dataset.scrollKey='profile-gallery';
    gallery.setAttribute('role','group');
    gallery.setAttribute('aria-label','配置例图选择');
    samples.append(gallery);
    strategy.append(samples);
    gallery.addEventListener('scroll',()=>{memory.galleryTop=gallery.scrollTop;},{passive:true});

    const paintNames=()=>{
        editing.textContent='当前编辑：'+p.name;
        const opt=eggProfile.options[settings.profiles.indexOf(p)+1];
        if(opt)opt.textContent=p.name;
        for(const view of views){
            const selected=multiple?settings.randomProfileIds.includes(view.profile.id):view.profile===p;
            view.name.textContent=view.profile.name;
            if(selected)view.name.prepend(fontAwesomeElement(defaultFontAwesomeIcon),' ');
            view.image.alt=view.profile.name+' 例图';
            view.tile.setAttribute('aria-label',(multiple?'选择生图配置 ':'选择配置 ')+view.profile.name);
            view.tile.setAttribute('aria-pressed',String(selected));
            view.edit?.setAttribute('aria-label','编辑配置 '+view.profile.name);
        }
    };

    for(const profile of settings.profiles){
        const card=node('article',undefined,'ika-sample-card'),tile=node('button',undefined,'ika-sample-tile');
        tile.type='button';
        tile.dataset.profileFocus='select:'+profile.id;
        card.dataset.editing=String(profile===p);
        card.dataset.multiple=String(multiple);
        const visual=node('div',undefined,'ika-sample-visual');
        const image=previousImages.get(tile.dataset.profileFocus)||node('img');
        const empty=node('span','暂无例图','ika-muted');
        const status=node('small','','ika-sample-status');
        image.loading='lazy';
        visual.append(image,empty,status);
        const name=node('span',undefined,'ika-sample-name');
        tile.append(visual,name);
        card.append(tile);
        gallery.append(card);
        bindButtonPress(tile,()=>{
            tile.focus({preventScroll:true});
            if(multiple){
                settings.randomProfileIds=settings.randomProfileIds.includes(profile.id)
                    ?settings.randomProfileIds.filter(id=>id!==profile.id)
                    :[...settings.randomProfileIds,profile.id];
            }else settings.active=settings.profiles.indexOf(profile);
            save();render();
        });
        let edit;
        if(multiple){
            edit=node('button',undefined,'ika-sample-edit');
            edit.type='button';
            edit.title=profile===p?'当前编辑':'编辑此配置';
            edit.dataset.profileFocus='edit:'+profile.id;
            if(profile===p)edit.setAttribute('aria-current','true');
            const icon=node('i',undefined,'fa-solid fa-pencil');
            icon.setAttribute('aria-hidden','true');
            edit.append(icon);
            card.append(edit);
            bindButtonPress(edit,()=>{
                edit.focus({preventScroll:true});
                settings.active=settings.profiles.indexOf(profile);
                save();render();
            });
        }
        const view={profile,tile,name,image,empty,status,edit,boundURL:image.dataset.ikaOriginalUrl};
        view.watchImage=img=>{
            img.onerror=()=>{
                if(view.image!==img||img.dataset.ikaOriginalUrl!==view.boundURL)return;
                view.failedURL=view.boundURL;
                img.hidden=true;empty.hidden=false;empty.textContent='图片不存在';
            };
        };
        view.watchImage(image);
        views.push(view);
    }
    paintNames();

    const promptDetails=node('details',undefined,'ika-sample-prompt');
    promptDetails.append(node('summary','例图提示词'));
    samples.append(promptDetails);
    const samplePrompt=field(promptDetails,'通用提示词',state.samplePromptDraft??settings.samplePrompt,value=>{
        if(!value.trim())throw Error('请填写例图提示词');
        state.samplePromptDraft=value;memory.samplePromptDraft=value;settings.samplePrompt=value.trim();save();
    },{type:'textarea'});
    samplePrompt.setAttribute('aria-label','例图提示词');
    setCommitPage(async()=>{
        if(!samplePrompt.value.trim())throw Error('请填写例图提示词');
        settings.samplePrompt=samplePrompt.value.trim();
        state.samplePromptDraft=undefined;
        delete memory.samplePromptDraft;
        save();
    });
    refreshSample.onclick=safe(async()=>{
        if(getPreviewState(p).busy)return;
        await getPageFlush()();
        void refreshProfilePreview(p,{ifChanged:getPreviewState(p).needsSave});
    });

    const paintPreviews=()=>{
        for(const view of views){
            const previewState=getPreviewState(view.profile);
            const failed=!!previewState.url&&view.failedURL===previewState.url;
            view.image.hidden=!previewState.url||failed;
            view.empty.hidden=!!previewState.url&&!failed;
            view.empty.textContent=failed?'图片不存在':'暂无例图';
            if(previewState.url&&!failed){
                if(view.boundURL!==previewState.url){
                    const image=node('img');image.alt=view.image.alt;view.image.replaceWith(image);view.image=image;view.watchImage(image);
                }
                view.boundURL=previewState.url;
                bindImage(view.image,previewState.url,{lazy:true});
            }
            view.status.textContent=previewState.status;
            view.status.hidden=!previewState.status;
        }
        const activeState=getPreviewState(p);
        enlargeSample.disabled=!activeState.url;
        refreshSample.disabled=activeState.busy;
        refreshSample.textContent=activeState.busy?activeState.status:activeState.needsSave?'查证例图保存':'刷新例图';
    };
    setPaintPreviews(paintPreviews);
    paintPreviews();

    field(prompts,'配置名称',p.name,v=>{p.name=v;paintNames();save();});
    const modelOptions=selectableModelOptions.some(([id])=>id===p.model)?selectableModelOptions:[[p.model,p.model],...selectableModelOptions];
    field(prompts,'NovelAI 模型',p.model,v=>{
        p.model=v;
        p.qualityPreset=resolvePresetId(v,'quality',p.qualityPreset);
        p.ucPreset=resolvePresetId(v,'uc',p.ucPreset);
        save();render();
    },{options:modelOptions});

    const presetBox=node('div',undefined,'ika-prompt-presets');
    prompts.append(presetBox);
    for(const [kind,key,label] of [['quality','qualityPreset','质量 Tags'],['uc','ucPreset','UC 负面预设']]){
        const id=resolvePresetId(p.model,kind,p[key]??defaults[key]);
        field(presetBox,label,id,value=>{p[key]=value;save();},{
            options:novelAIPresets(p.model,kind).map(item=>[item.id,PRESET_NAMES[item.id]??item.name]),
        });
    }

    const promptUpload=node('input');
    promptUpload.type='file';promptUpload.accept='.json,application/json';promptUpload.hidden=true;
    promptUpload.dataset.miaoPromptImport=promptUpload.dataset.ikaPromptImport='true';
    profiles.append(promptUpload);
    const importPrompts=action(actions,'导入画师串',()=>promptUpload.click());
    profiles.append(exportReady);
    action(actions,'导出画师串',()=>runExport(p));

    promptUpload.onchange=safe(async()=>{
        const file=promptUpload.files?.[0];if(!file)return;
        importPrompts.disabled=true;
        try{
            const imported=await readPromptFiles(file,settings.profiles);
            const previous=settings.profiles[settings.active];
            ensureProfileIds(imported);
            const first=settings.profiles.length;
            settings.profiles.push(...imported);
            settings.active=first;
            try{await persistSettings();}
            catch(error){
                if(['unconfirmed','superseded','cancelled'].includes(error.status)){render();throw error;}
                settings.profiles=settings.profiles.filter(profile=>!imported.includes(profile));
                settings.active=Math.max(0,settings.profiles.indexOf(previous));
                save();throw error;
            }
            render();
        }finally{promptUpload.value='';importPrompts.disabled=false;}
    });

    const promptTabs=node('div',undefined,'ika-prompt-tabs');
    promptTabs.setAttribute('role','tablist');
    promptTabs.setAttribute('aria-label','提示词类型');
    prompts.append(promptTabs);
    const fields=new Map(),tabs=new Map();
    const syncPromptTabs=()=>{
        for(const [key,control] of fields){
            control.closest('.ika-field').hidden=key!==state.promptTab;
            tabs.get(key).setAttribute('aria-selected',String(key===state.promptTab));
        }
    };
    for(const [key,label] of [['positive','正面'],['negative','负面']]){
        const tab=node('button',label);
        tab.type='button';tab.setAttribute('role','tab');
        tab.onclick=()=>{state.promptTab=key;syncPromptTabs();};
        promptTabs.append(tab);tabs.set(key,tab);
        const control=field(prompts,label+'提示词',p[key],v=>{p[key]=v;save();},{type:'textarea'});
        control.placeholder=key==='positive'?'风格、质量、画师':'负面标签';
        fields.set(key,control);
    }
    syncPromptTabs();

    const sideColumn=node('div',undefined,'ika-config-side');
    workspace.append(sideColumn);
    const params=section(sideColumn,'生成参数');
    const isV5=isV5Model(p.model);
    if(!isV5){
        const varietyToggle=node('label',undefined,'ika-switch-row'),varietyCheck=node('input');
        varietyCheck.type='checkbox';
        varietyCheck.disabled=!supportsVarietyBoost(p.model);
        varietyCheck.checked=!varietyCheck.disabled&&p.varietyBoost===true;
        varietyCheck.onchange=()=>{p.varietyBoost=varietyCheck.checked;save();};
        varietyToggle.append(node('span','多样性 Variety+'),varietyCheck);
        params.append(varietyToggle);
        if(varietyCheck.disabled)fieldHint(varietyCheck,'当前模型不支持多样性');
    }

    let fallbackWrap=null,widthInput=null,heightInput=null;
    const sizeButtons=[];
    const syncSizePresets=()=>{
        for(const {button,preset} of sizeButtons){
            const selected=String(p.width===preset.width&&p.height===preset.height);
            button.dataset.selected=selected;
            button.setAttribute('aria-pressed',selected);
        }
    };
    const syncSizeMode=()=>{
        const isAi=p.imageSizeMode==='ai';
        if(fallbackWrap)fallbackWrap.hidden=!isAi;
        sizes.hidden=isAi;
        if(widthInput)widthInput.closest('.ika-field').hidden=isAi;
        if(heightInput)heightInput.closest('.ika-field').hidden=isAi;
    };

    field(params,'尺寸模式',p.imageSizeMode??'fixed',value=>{p.imageSizeMode=value;syncSizeMode();save();},{segmented:true,options:[['fixed','固定尺寸'],['ai','自适应构图']]});
    const fallback=field(params,'失败时使用',p.imageOrientationFallback??'portrait',value=>{p.imageOrientationFallback=value;save();},{options:[['portrait','竖图 832×1216'],['landscape','横图 1216×832']]});
    fieldHint(fallback,'AI 为每张图选择横构图或竖构图，未成功时使用所选尺寸。');
    fallbackWrap=fallback.closest('.ika-field');

    const sizes=node('div',undefined,'ika-size-options');
    params.append(sizes);
    for(const preset of sizePresets){
        const b=action(sizes,preset.name,()=>{
            p.width=preset.width;p.height=preset.height;
            if(widthInput)widthInput.value=String(preset.width);
            if(heightInput)heightInput.value=String(preset.height);
            syncSizePresets();
            save();
        },{flush:false});
        b.append(node('small',`${preset.width}×${preset.height}`));
        b.classList.add('ika-size-preset');
        sizeButtons.push({button:b,preset});
    }
    syncSizePresets();

    const grid=node('div',undefined,'ika-param-grid');
    params.append(grid);
    for(const [key,label,type] of [
        ['width','宽度','number'],
        ['height','高度','number'],
        ['steps','步数','number'],
        ['scale','Guidance','number'],
        ['guidanceRescale','Guidance Rescale','number'],
        ['seed','种子','number'],
        ['sampler','采样器','text'],
        ['scheduler','噪声表','text'],
    ]){
        const choices=key==='sampler'?SAMPLER_OPTIONS:key==='scheduler'?SCHEDULER_OPTIONS:null;
        const options=choices&&!choices.some(([id])=>id===p[key])?[[p[key],p[key]],...choices]:choices;
        const input=field(grid,label,p[key],v=>{p[key]=v;if(key==='width'||key==='height')syncSizePresets();save();},{type,options});
        if(key==='width')widthInput=input;
        if(key==='height')heightInput=input;
        if(key==='steps')input.closest('.ika-field').classList.add('ika-param-row-start');
        if(key==='guidanceRescale'){input.min='0';input.max='1';input.step='0.01';input.disabled=!supportsGuidanceRescale(p.model);}
    }
    syncSizeMode();

    if(!isV5){
        const vibes=section(sideColumn,'Vibe');
        vibes.classList.add('ika-config-vibes');
        const vibeToggle=node('label',undefined,'ika-switch-row'),vibeCheck=node('input');
        vibeCheck.type='checkbox';
        vibeCheck.disabled=!vibeModelKeys[p.model];
        vibeCheck.checked=!vibeCheck.disabled&&p.vibeEnabled!==false;
        vibeToggle.append(node('span','启用 Vibe'),vibeCheck);
        vibes.append(vibeToggle);
        if(vibeCheck.disabled)fieldHint(vibeCheck,'当前模型不支持 Vibe');
        const vibePanel=node('div',undefined,'ika-vibe-panel');
        vibePanel.style.display='contents';
        vibes.append(vibePanel);
        const paintVibePanel=()=>{
            vibePanel.replaceChildren();
            if(!vibeModelKeys[p.model]||p.vibeEnabled===false)return;
            const choices=node('div',undefined,'ika-vibe-choices');
            const modeGroup=field(vibePanel,'使用方式',p.vibeMode??'multiple',value=>{
                if(value==='multiple'&&(p.vibes||[]).length>4){modeGroup.value=p.vibeMode??'random';throw Error('当前候选超过 4 个，请先减少勾选，再切换「多个」');}
                p.vibeMode=value;save();void profileVibes(choices,p);
            },{segmented:true,options:[['random','随机 1 个'],['multiple','多个（最多 4 个）']]});
            vibePanel.append(choices);
            void profileVibes(choices,p);
        };
        vibeCheck.onchange=()=>{p.vibeEnabled=vibeCheck.checked;paintVibePanel();save();};
        paintVibePanel();
    }
}
