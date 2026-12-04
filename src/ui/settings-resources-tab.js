import {uiNode as node} from './dom.js';
import {createPromptAutosave} from './prompt-autosave.js';
import {promptPlacementCapabilities} from '../platform/prompt-placement.js';
import {createPromptModulesView} from './prompt-modules-view.js';
import {createPromptParametersView} from './prompt-parameters-view.js';

export function renderResourcesTab({
    body,root,settings,memory,promptPresetOptions,
    section,field,action,onError,confirmAction,render,
    savePromptConfig,reloadPromptConfig,reinstallRegex,readPromptParameters,savePromptParameters,saveCapture,
    getPageFlush,setPageFlush,getPageDispose,setPageDispose,setCommitPage,setPromptModules,
}){
    const promptPair=node('div',undefined,'ika-section-pair');
    body.append(promptPair);
    const resources=section(promptPair,'提示词来源');

    if(!settings.promptConfig){
        resources.append(node('p','提示词配置尚未保存，请重新加载后重试；原设置保留。'));
        return;
    }

    const status=node('p','','ika-muted');
    status.setAttribute('role','status');
    resources.append(status);

    const reload=action(resources,'读取最新配置',async()=>{
        memory.promptRecovery=[...body.querySelectorAll('input:not([type=file]),textarea')].map(n=>({
            label:n.getAttribute('aria-label')||n.closest('label')?.textContent||n.id,
            value:n.type==='checkbox'?n.checked:n.value,
        }));
        await reloadPromptConfig();
        render();
    },{flush:false});
    reload.hidden=true;
    root.onPromptExternal=()=>{status.textContent='提示词已在其他页面更改；当前草稿保留，可读取最新配置。';reload.hidden=false;};

    if(memory.promptRecovery){
        const recovery=node('details');
        recovery.append(node('summary','读取前的本页草稿'));
        const draft=node('textarea');
        draft.readOnly=true;
        draft.value=JSON.stringify(memory.promptRecovery,null,2);
        draft.setAttribute('aria-label','恢复草稿');
        recovery.append(draft);
        resources.append(recovery);
    }

    let parametersView,modulesView;
    const retryPublish=action(resources,'重试提示词更新',()=>savePanelPrompt(settings.promptConfig),{flush:false});
    retryPublish.hidden=true;

    const savePanelPrompt=async(next,options)=>{
        const visible=!options?.silentChoice;
        if(visible)retryPublish.hidden=true;
        try{
            await savePromptConfig(next,options);
            await parametersView?.refresh();
            modulesView?.refresh({published:true});
            if(visible)status.textContent='';
        }catch(error){
            if(visible){status.textContent=error.message;retryPublish.hidden=error.stage!=='publish';}
            throw error;
        }
    };

    const source=field(resources,'来源',settings.promptConfig.mode,async value=>{
        try{
            await getPageFlush()();
            await savePanelPrompt({...settings.promptConfig,mode:value},{paths:[['mode']]});
            render();
        }catch(error){
            source.value=settings.promptConfig.mode;
            onError(error);
        }
    },{segmented:true,options:[['builtin','内置'],['external','世界书']]});

    if(settings.promptConfig.mode==='builtin'&&settings.promptConfig.treeRevision!==5){
        resources.append(node('p','旧提示词存在升级冲突，原配置保留；请核对自定义正文后重试。','ika-notice'));
    }

    if(settings.promptConfig.mode==='builtin'&&settings.promptConfig.treeRevision===5){
        const preset=field(resources,'内置提示词',settings.promptConfig.preset??'character',async value=>{
            preset.disabled=true;
            try{
                await getPageFlush()();
                await savePanelPrompt({...settings.promptConfig,preset:value},{paths:[['preset']]});
            }finally{
                preset.value=settings.promptConfig.preset??'character';
                preset.disabled=false;
            }
        },{options:promptPresetOptions});

        const placement=node('div',undefined,'ika-prompt-fields');
        resources.append(placement);
        const depth=field(placement,'注入深度',String(settings.promptConfig.injection.depth),()=>{});
        depth.type='number';
        depth.min='0';
        depth.max=String(promptPlacementCapabilities.limits.maxDepth);
        depth.step='1';

        const placementDraft=createPromptAutosave({
            onError:error=>{status.textContent=error.message;depth.setAttribute('aria-invalid','true');},
            run:async()=>{
                if(!/^\d+$/.test(depth.value))throw Error('注入深度需为 0～10000 的整数');
                const value=Number(depth.value);
                if(value!==settings.promptConfig.injection.depth){
                    await savePanelPrompt({...settings.promptConfig,injection:{...settings.promptConfig.injection,depth:value}});
                }
            },
        });
        depth.oninput=placementDraft.schedule;
        depth.onchange=()=>{void placementDraft.flush().catch(error=>{status.textContent=error.message;});};

        parametersView=createPromptParametersView({
            read:readPromptParameters,
            save:async values=>{const result=await savePromptParameters(values);modulesView?.refresh();return result;},
            onError,
        });
        promptPair.append(parametersView.element);

        const switches=node('div',undefined,'ika-base-switches');
        parametersView.element.append(switches);
        for(const [label,id] of [['使用同人角色','fan'],['开启彩蛋','egg']]){
            const row=node('div',undefined,'ika-base-switch-row');
            const wrap=node('label',undefined,'ika-prompt-switch');
            const control=node('input');
            control.type='checkbox';
            control.setAttribute('role','switch');
            control.setAttribute('aria-label',label);
            control.checked=id==='fan'?settings.promptConfig.flags.fan:settings.promptConfig.enabledById.egg;
            control.onchange=async()=>{
                try{
                    await savePanelPrompt(
                        id==='fan'
                            ?{...settings.promptConfig,flags:{fan:control.checked}}
                            :{...settings.promptConfig,enabledById:{...settings.promptConfig.enabledById,egg:control.checked}},
                        {paths:[id==='fan'?['flags','fan']:['enabledById','egg']]},
                    );
                }catch(error){
                    control.checked=id==='fan'?settings.promptConfig.flags.fan:settings.promptConfig.enabledById.egg;
                    onError(error);
                }
            };
            wrap.append(control,node('span',undefined,'ika-prompt-switch-track'));
            row.append(node('span',label),wrap);
            switches.append(row);
        }

        modulesView=createPromptModulesView({
            settings,
            save:savePanelPrompt,
            confirmAction,
            onError,
            parent:()=>root.closest('dialog')||root,
            expanded:memory.promptExpanded,
        });
        setPromptModules(modulesView);
        body.append(modulesView);

        const oldDispose=getPageDispose();
        setPageDispose(()=>{oldDispose();placementDraft.dispose();parametersView.dispose();modulesView.dispose();});
        setPageFlush(async()=>{await placementDraft.flush();await parametersView.commit();await modulesView.commit();});
    }

    const capture=section(body,'捕捉标签');
    const start=field(capture,'起始标签',settings.startTag,()=>{});
    const end=field(capture,'结束标签',settings.endTag,()=>{});
    capture.classList.add('ika-capture-fields');
    start.placeholder='image###';
    end.placeholder='###';
    if(settings.promptConfig.mode==='builtin')action(capture,'重新导入正则',reinstallRegex);

    const sample=node('pre',undefined,'ika-capture-sample');
    const captureStatus=node('p','','ika-muted');
    captureStatus.id='ika-capture-status';
    captureStatus.setAttribute('role','status');
    capture.append(sample,captureStatus);
    start.setAttribute('aria-describedby',captureStatus.id);
    end.setAttribute('aria-describedby',captureStatus.id);

    const captureDraft=createPromptAutosave({
        onError:error=>{captureStatus.textContent=error.message;start.setAttribute('aria-invalid','true');end.setAttribute('aria-invalid','true');},
        run:async()=>{
            if(start.value!==settings.startTag||end.value!==settings.endTag){
                await saveCapture(start.value,end.value);
                start.removeAttribute('aria-invalid');
                end.removeAttribute('aria-invalid');
                captureStatus.textContent='';
            }
        },
    });
    const updateSample=()=>{sample.textContent=start.value+'\nprompt\n'+end.value;captureDraft.schedule();};
    for(const input of [start,end]){
        input.addEventListener('input',updateSample);
        input.addEventListener('compositionstart',captureDraft.compositionStart);
        input.addEventListener('compositionend',captureDraft.compositionEnd);
    }
    sample.textContent=start.value+'\nprompt\n'+end.value;

    const previousFlush=getPageFlush();
    const combinedFlush=async()=>{await previousFlush();await captureDraft.flush();};
    setPageFlush(combinedFlush);
    const previousDispose=getPageDispose();
    setPageDispose(()=>{previousDispose();captureDraft.dispose();});
    setCommitPage(combinedFlush);
}
