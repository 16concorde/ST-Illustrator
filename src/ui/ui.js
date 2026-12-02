import {uiNode as node} from './dom.js';
import {createMigrationView} from './migration-view.js';
import {accountUiTheme,uiThemes} from './theme-names.js';
import {createVibeEncodingView} from './vibe-encoding-view.js';
import {createSettingsPanelSession} from './settings-panel-session.js';
import {setUIIcon,uiIcons} from './fontawesome-icons.js';
import {createPromptAutosave} from './prompt-autosave.js';
import {promptPlacementCapabilities} from '../platform/prompt-placement.js';
import {createCharacterBindingsView} from './character-bindings-view.js';
import {createPromptModulesView} from './prompt-modules-view.js';
import {migrateTreeSettings} from '../prompts/tree-settings.js';
import {reconcileProfileSelection} from '../profiles/profile-selection.js';
import {createPromptParametersView} from './prompt-parameters-view.js';
import {validateQueueURL} from '../queue/cloud-queue.js';
import {bindButtonPress} from './button-press.js';
import {readPromptFiles} from '../prompts/prompt-files.js';
import {ensureProfileIds,moveProfile,planProfileRemoval} from '../profiles/profile-previews.js';
import {browseArchive} from '../images/image-archives.js';
import {showArchivePicker} from './archive-picker.js';
import {sizePresets,pageItems,defaults,normalizeProfile,compareImagesNewest,supportsVarietyBoost,supportsGuidanceRescale} from '../core/core.js';
import {vibeModelKeys} from '../vibe/vibe.js';
import {novelAIPresets,resolvePresetId} from '../novelai/novelai-presets.js';
import {defaultFontAwesomeIcon,fontAwesomeElement} from './fontawesome-icons.js';
import {onlineEncodingAvailable,resolveCustomEndpoints} from '../novelai/nai-connection.js';
const promptPresetOptions=[['character','角色重心'],['cinematic','电影分镜']];
const models=[['nai-diffusion-5-full','V5 Full'],['nai-diffusion-5-curated','V5 Curated'],['nai-diffusion-4-5-full','V4.5 Full'],['nai-diffusion-4-5-curated','V4.5 Curated'],['nai-diffusion-4-full','V4 Full'],['nai-diffusion-4-curated-preview','V4 Curated'],['nai-diffusion-3','V3 Anime'],['nai-diffusion-furry-3','V3 Furry']];

const panelMemory=new WeakMap();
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
export function createSettingsPanel({initializeUiTheme,migrationPreview,confirmMigration,confirmAction=confirmMigration,characterBindings,settings:runtimeSettings,savePanelSettingsPatch,confirmDeleteProfiles,confirmCustomVibeOrigin,exportPromptFile,restorePromptPreview,refreshProfilePreview,getPreviewState,initialTab,cleanLegacyCopies,buildThumbnails,theme,onTheme,onChange:changed,onError,saveKey,saveCustomConnection,readConnectionKey,reinstallRegex,readPromptParameters,savePromptParameters,savePromptConfig,reloadPromptConfig,listImages,deleteImages,saveCapture,queueStatus,openImage,downloadImages,bindImage,imageStorage,chooseFloatingIcon,checkUpdate,installUpdate,refreshPage,listVibes,getVibePreview,findVibeEncoding,getVibeSaveState,retryVibeSave,importVibeFiles,exportVibeFiles,encodeVibe,deleteVibe,renameVibe,directKeyStatus,closeSettings}) {
    const memory=panelMemory.get(runtimeSettings)||{galleryTop:0};panelMemory.set(runtimeSettings,memory);memory.promptExpanded??=new Set();
    const root=node('section',undefined,'ika-settings');root.id='ika-settings';
    const panelSession=createSettingsPanelSession({settings:runtimeSettings,persist:savePanelSettingsPatch,onState:({error})=>{syncAppearance();const text=error?.message||'',failed=!!error;const status=root.querySelector('.ika-panel-save-status');if(status){status.textContent=text;status.hidden=!text;root.querySelector('.ika-panel-save-retry').hidden=!failed;const resolve=root.querySelector('.ika-panel-save-resolve');if(resolve)resolve.hidden=!panelSession.canResolveConflict();}}});
    const settings=panelSession.view,save=()=>{ensureProfileIds(settings.profiles);return panelSession.request();},persistSettings=async()=>{ensureProfileIds(settings.profiles);await panelSession.request();await panelSession.flush();},onChange=(...args)=>{void panelSession.flush().then(()=>changed(...args)).catch(()=>{});};
    let fieldsLifecycle=[],renderRequest=0;
    const about=node('footer',undefined,'ika-about');
    about.setAttribute('aria-label','关于');
    const displayName=node('strong','鱿鱿绘','ika-about-name'),authorLabel=node('div',undefined,'ika-about-credits');
    const versionLabel=node('span','版本读取中…','ika-version');
    let activeTab=initialTab||(matchMedia('(max-width:680px)').matches?'overview':'generation'),fieldId=0,promptTab='positive',selectedVibeId=null,samplePromptDraft=memory.samplePromptDraft,sortingProfiles=false;
    const safe=fn=>async()=>{try{await fn();}catch(e){onError(e);}};
    const updateBox=node('div',undefined,'ika-update-status');updateBox.setAttribute('aria-live','polite');
    about.append(node('h3','关于','ika-sr-only'),displayName,versionLabel,authorLabel,updateBox);
    let migrationPage=null,bindingPage=null,promptModules=null,pageFlush=async()=>{},pageDispose=()=>{};
    const leaveBindings=async()=>{try{await pageFlush();return !bindingPage||await bindingPage.guardLeave();}catch(error){onError(error);return false;}};
    let paintPreviews=()=>{},renderEpoch=0,batchExport=false;const exportSelection=new Set();
    let vibeWorkspace=false;memory.vibeDraft??={};
    let batchVibes=false,vibeTransferBusy=false;const vibeSelection=new Set();
    let updateData=null,updateBusy=false,updateError='',updated=false;
    let checkedUpdates=false,themeReady=!initializeUiTheme,themeError='',initializing=false;
    function syncAppearance(){
        const value=accountUiTheme(settings);
        root.dataset.ikaUiTheme=value;
        for(const radio of root.querySelectorAll('.ika-theme-option input')){
            radio.checked=radio.value===value;
            radio.disabled=!themeReady;
            radio.parentElement.querySelector('small').hidden=!radio.checked;
        }
        const status=root.querySelector('.ika-theme-status');
        if(status){
            status.textContent=themeError||(!themeReady?'正在确认账户外观…':'');
            status.dataset.failed=String(!!themeError);
            status.hidden=!status.textContent;
            root.querySelector('.ika-theme-retry').hidden=!themeError;
        }
    }
    async function loadAppearance(){
        if(initializing||themeReady)return;
        initializing=true;themeError='';syncAppearance();
        try{await initializeUiTheme();panelSession.refresh();themeReady=true;}
        catch(error){themeError=error.message;}
        finally{initializing=false;syncAppearance();}
    }
    function paintUpdate(){
        updateBox.replaceChildren();
        updateBox.dataset.state=updateError?'error':updated?'success':updateData?.needsReload||updateData?.isUpToDate===false?'warning':'';
        if(updateBusy){updateBox.append(node('span','检查中…'));return;}
        if(updated){updateBox.append(node('span','更新完成…'));return;}
        if(updateError)updateBox.append(node('span',updateError));
        else updateBox.append(node('span',updateData?.needsReload?'更新已安装，等待刷新':updateData?.isUpToDate===false?'发现新版本':updateData?'已是最新':''));
        action(updateBox,'检查并更新',async()=>{
            updateBusy=true;updateError='';paintUpdate();
            try{updateData=await checkUpdate(true);if(updateData.needsReload||updateData.isUpToDate===false){if(!updateData.needsReload)await installUpdate();updated=true;paintUpdate();await refreshPage();}}
            catch(error){updateError=error.message;updated=false;}
            finally{updateBusy=false;paintUpdate();}
        });
    }
    async function checkLatest(force=false){updateBusy=true;paintUpdate();try{updateData=await checkUpdate(force);}catch(error){updateError=error.message;}finally{updateBusy=false;paintUpdate();}}
    async function readManifest(){
        try{
            const response=await fetch(new URL('../../manifest.json',import.meta.url),{cache:'no-store'});
            if(!response.ok)throw Error('版本读取失败');
            const {version,display_name,author,homePage}=await response.json();
            if(typeof display_name==='string'&&display_name.trim())displayName.textContent=display_name.trim();
            if(typeof author==='string'&&author.trim()){
                for(const line of author.trim().split(/\s*(?=二改\s*@)/u)){
                    const credit=line.match(/^(原作者|二改)\s*(@.+)$/u);
                    const row=node('div');
                    authorLabel.append(row);
                    if(!credit){row.textContent=line;continue;}
                    const original=credit[1]==='原作者';
                    const title=original?'喵喵文生图':displayName.textContent;
                    const url=original?'https://github.com/AYUUKI-K/Meow-Text-to-Image':homePage;
                    if(typeof url==='string'&&/^https?:\/\//i.test(url)){
                        const link=node('a',undefined,'ika-about-link');
                        link.href=url;link.target='_blank';link.rel='noopener noreferrer';
                        link.append(fontAwesomeElement({family:'brands',name:'fa-github',unicode:'f09b'}),`「${title}」`);
                        row.append(link);
                    }else{row.append(`「${title}」`);}
                    row.append(' '+credit[2]);
                }
            }
            versionLabel.textContent=typeof version==='string'&&version.trim()?`v${version.trim()}`:'版本未知';
        }catch{versionLabel.textContent='版本未知';}
    }
    function action(parent,label,fn,primary=false) {
        const b=node('button',label,`ika-button${primary?' ika-primary':''}`);b.type='button';
        const invoke=safe(async()=>{if(b.disabled)return;b.disabled=true;try{if(!/^(重试|保留当前草稿|读取最新|继续|取消|放弃|清除 Key)/.test(label))await pageFlush();await fn();}finally{b.disabled=false;}});if(/^(删除|清理)/.test(label))bindButtonPress(b,invoke);else b.onclick=invoke;parent.append(b);return b;
    }
    function field(parent,label,value,change,{type='text',options,wide=false}={}) {
        const wrap=node('label',undefined,`ika-field${wide?' ika-wide':''}`);wrap.append(node('span',label));
        const control=node(options?'select':type==='textarea'?'textarea':'input');if(!options&&type!=='textarea')control.type=type;
        if(options)for(const [value,text] of options){const o=node('option',text);o.value=value;control.append(o);}
        control.setAttribute('aria-label',label);control.id='ika-field-'+(++fieldId);wrap.htmlFor=control.id;
        control.value=value??'';
        if(type==='number'){control.step='any';control.inputMode='decimal';}
        const event=options?'change':'input';
        const status=node('small','','ika-field-error');status.id=control.id+'-error';status.setAttribute('role','status');control.setAttribute('aria-describedby',status.id);
        const report=error=>{status.textContent=error.message;control.setAttribute('aria-invalid','true');};
        const apply=async()=>{if(type==='number'&&(!control.value.trim()||!Number.isFinite(Number(control.value))||!control.checkValidity()))throw Error(label+'需填写有效数值');const ranges={宽度:[64,2048,64],高度:[64,2048,64],步数:[1,50,1],Guidance:[0,10],'Guidance Rescale':[0,1],种子:[-1,4294967295,1],参考强度:[0,1]};if(type==='number'&&ranges[label]){const [min,max,step]=ranges[label],value=Number(control.value);if(value<min||value>max||step&&value%step!==0)throw Error(label+'范围为 '+min+'～'+max+(step?'，步进 '+step:''));}await change(type==='number'?Number(control.value):control.value);status.textContent='';control.removeAttribute('aria-invalid');};
        if(activeTab==='resources')control.addEventListener(event,()=>{void Promise.resolve().then(apply).catch(report);});
        else{const draft=createPromptAutosave({run:apply,onError:report});fieldsLifecycle.push(draft);control.addEventListener(event,()=>{draft.schedule();if(options)void draft.flush().catch(report);});control.addEventListener('compositionstart',draft.compositionStart);control.addEventListener('compositionend',draft.compositionEnd);}

        const controls=node('span',undefined,'ika-field-controls');
        controls.append(control,status);wrap.append(controls);parent.append(wrap);return control;
    }
    function fieldHint(control,text) {
        const hint=node('small',text,'ika-muted');
        hint.id='ika-field-hint-'+(++fieldId);
        const description=control.getAttribute('aria-describedby');
        control.setAttribute('aria-describedby',description ? description+' '+hint.id : hint.id);
        const caption=control.closest('label').firstElementChild;
        if(!control.hasAttribute('aria-label'))control.setAttribute('aria-label',caption.textContent);
        control.closest('label').append(hint);
    }
    function section(parent,title) {const box=node('section',undefined,'ika-section');box.append(node('h3',title));parent.append(box);return box;}
    function showPreparedFile(parent,result){
        parent.replaceChildren();parent.hidden=!result?.name;if(parent.hidden)return;
        const filename=field(parent,'文件名',result.name,()=>{});filename.readOnly=true;filename.onclick=()=>filename.select();
        const actions=node('div',undefined,'ika-actions');parent.append(actions);
        if(result.share)action(actions,'分享文件',result.share,true);
        action(actions,'保存文件',result.save);action(actions,'复制文件名',result.copy);parent.scrollIntoView({block:'nearest'});
    }
    async function profileVibes(parent,p){
        parent.append(node('p','读取中…','ika-muted'));
        try{
            const items=await listVibes();parent.replaceChildren();
            if(!items.length){parent.append(node('p','暂无 Vibe','ika-muted'));return;}
            for(const item of items){
                const row=node('div',undefined,'ika-vibe-choice'),label=node('label',undefined,'ika-switch-row'),check=node('input');check.type='checkbox';
                const variants=item.variants.filter(v=>v.model===vibeModelKeys[p.model]);
                let binding=(p.vibes||[]).find(v=>v.id===item.id);check.checked=!!binding;check.disabled=(!variants.length&&!binding)||(!binding&&p.vibeMode!=='random'&&(p.vibes||[]).length>=4);
                check.onchange=()=>{p.vibes??=[];if(check.checked&&p.vibeMode!=='random'&&p.vibes.length>=4){check.checked=false;onError(Error('最多同时启用 4 个 Vibe'));return;}if(check.checked)p.vibes.push({id:item.id,key:variants[0].key,strength:0.6});else p.vibes=p.vibes.filter(v=>v.id!==item.id);save();profileVibes(parent,p);};
                label.append(node('span',item.name),check);row.append(label);
                if(binding){
                    const grid=node('div',undefined,'ika-grid');row.append(grid);
                    const options=variants.map(v=>[v.key,`信息提取 ${v.information}`]);if(!variants.some(v=>v.key===binding.key))options.unshift([binding.key,'编码不匹配，请重新选择']);
                    field(grid,'编码',binding.key,v=>{binding.key=v;save();},{options});
                    const strength=field(grid,'参考强度',binding.strength,v=>{binding.strength=v;save();},{type:'number'});strength.min='0';strength.max='1';strength.step='0.05';
                }
                if(!variants.length)row.append(node('p','缺少当前模型编码','ika-muted'));
                parent.append(row);
            }
        }catch(error){parent.replaceChildren(node('p',error.message,'ika-muted'));}
    }
    async function deleteProfiles(ids){
        const initial=planProfileRemoval(settings,ids);
        if(!await confirmDeleteProfiles(initial.removed))return;
        const plan=planProfileRemoval(settings,ids),previous=settings.profiles,active=settings.active,policy={profileSelectionMode:settings.profileSelectionMode,randomProfileIds:[...settings.randomProfileIds],eggProfileEnabled:settings.eggProfileEnabled,eggProfileId:settings.eggProfileId},body=root.querySelector('.ika-panel-body'),wasInert=body.inert;
        const locked=[...root.querySelectorAll('.ika-drawer-back,.ika-tabs>button')].map(button=>[button,button.disabled]);
        body.inert=true;for(const [button] of locked)button.disabled=true;root.setAttribute('aria-busy','true');
        settings.profiles=plan.profiles;settings.active=plan.active;const warnings=reconcileProfileSelection(settings);
        try{
            await persistSettings();
            for(const id of ids)exportSelection.delete(id);
            render();for(const warning of warnings)onError(Error(warning));
        }catch(error){if(['unconfirmed','superseded','cancelled'].includes(error.status)){render();throw error;}settings.profiles=previous;settings.active=active;Object.assign(settings,policy);save();throw error;}
        finally{body.inert=wasInert;for(const [button,disabled] of locked)button.disabled=disabled;root.removeAttribute('aria-busy');}
    }
    function render(){const request=++renderRequest;if(!root.children.length){paint();return;}void pageFlush().then(()=>{if(request===renderRequest)paint();}).catch(error=>{const status=root.querySelector('.ika-panel-save-status');if(status){status.hidden=false;status.textContent=error.message;}});}
    function paint() {
        for(const draft of fieldsLifecycle)draft.dispose();fieldsLifecycle=[];panelSession.refresh();
        pageDispose();root.onKeyChanged=null;migrationPage=null;promptModules=null;pageDispose=()=>{};pageFlush=async()=>{};root.onPromptExternal=null;
        bindingPage?.dispose();bindingPage=null;
        const profileFocus=root.contains(document.activeElement)?document.activeElement.dataset.profileFocus:undefined;
        const previousGallery=root.querySelector('.ika-sample-gallery');if(previousGallery)memory.galleryTop=previousGallery.scrollTop;
        const previousImages=new Map();
        for(const tile of previousGallery?.querySelectorAll('[data-profile-focus]')||[]){
            const image=tile.querySelector('img[data-ika-original-url]:not([hidden])');
            if(image)previousImages.set(tile.dataset.profileFocus,image);
        }
        const galleryTop=memory.galleryTop;
        const epoch=++renderEpoch,keep=root.dataset.section===activeTab,scroller=root.closest('.popup-content'),outerTop=scroller?.scrollTop,positions=new Map([...root.querySelectorAll('[data-scroll-key]')].map(item=>[item.dataset.scrollKey,{top:item.scrollTop,left:item.scrollLeft}]));
        paintPreviews=()=>{};ensureProfileIds(settings.profiles);reconcileProfileSelection(settings);root.replaceChildren();root.dataset.theme=theme();
        root.dataset.section=activeTab;
        let commitPage=async()=>{};
        const header=node('header',undefined,'ika-header');const brand=node('div',undefined,'ika-brand');
        const back=node('button',undefined,'ika-drawer-back');back.type='button';setUIIcon(back,uiIcons.back);back.setAttribute('aria-label','返回功能列表');back.hidden=activeTab==='overview';back.onclick=async()=>{if(activeTab==='vibes'&&vibeWorkspace){if(!await leaveBindings())return;vibeWorkspace=false;render();return;}if((migrationPage?.element.parentElement.open && migrationPage.back()) || bindingPage?.back())return;if(!await leaveBindings())return;const previous=activeTab;activeTab='overview';render();requestAnimationFrame(()=>root.querySelector('.ika-overview-row[aria-label="'+({generation:'生成',config:'配置',vibes:'Vibe',resources:'提示词',bindings:'角色管理',images:'图库',preferences:'设置'}[previous])+'"]')?.focus());root.closest('.popup-content')?.scrollTo({top:0});};header.append(back);
        if(activeTab==='overview'){
            const title=node('h2');
            title.setAttribute('aria-label','鱿鱿绘');
            const first=node('span','鱿','ika-title-char');
            const middle=node('span','鱿','ika-title-char');
            const last=node('span','绘','ika-title-char ika-title-accent');
            const superKana=node('span','スーパー','ika-title-kana ika-title-kana-super');
            const paintKana=node('span','イカペイント','ika-title-kana ika-title-kana-paint');
            for(const kana of [superKana,paintKana]){
                kana.lang='ja';
                kana.setAttribute('aria-hidden','true');
            }
            first.append(superKana);
            last.append(paintKana);
            title.append(first,middle,last);
            brand.append(title);
            header.append(brand);
        }
        header.dataset.compact=String(activeTab!=='overview');
        const close=node('button',undefined,'ika-drawer-close');close.type='button';setUIIcon(close,uiIcons.close);close.setAttribute('aria-label','关闭设置');close.onclick=safe(()=>closeSettings());header.append(close);root.append(header);
        const tabs=node('nav',undefined,'ika-tabs');tabs.setAttribute('aria-label','设置分区');
        const sections=[
                ['generation','生成','sliders'],
                ['config','配置','layer-group'],
                ['vibes','Vibe','wand-magic-sparkles'],
                ['resources','提示词','book'],
                ['bindings','角色管理','users'],
                ['images','图库','images'],
                ['preferences','设置','gear'],
            ];
        for(const [id,label] of sections){
            const b=node('button',label);b.type='button';b.dataset.active=String(activeTab===id);b.setAttribute('aria-pressed',String(activeTab===id));b.onclick=async()=>{if(!await leaveBindings())return;activeTab=id;render();root.closest('.popup-content')?.scrollTo({top:0});};tabs.append(b);
        }root.append(tabs);
        const body=node('div',undefined,'ika-panel-body');body.dataset.scrollKey='panel-'+activeTab;root.append(body);
        const saveStatus=node('p','','ika-panel-save-status ika-muted');saveStatus.setAttribute('role','status');saveStatus.hidden=true;body.append(saveStatus);const retry=action(body,'重试设置保存',()=>panelSession.retry());retry.classList.add('ika-panel-save-retry');retry.hidden=true;const resolve=action(body,'保留当前草稿并覆盖冲突字段',async()=>{await panelSession.resolveConflict();});resolve.classList.add('ika-panel-save-resolve');resolve.hidden=!panelSession.canResolveConflict();
        const p=settings.profiles[settings.active];
        if(activeTab==='overview'){
            const overview=node('nav',undefined,'ika-overview');overview.setAttribute('aria-label','功能列表');body.append(overview);
            const statsController=new AbortController();
            pageDispose=()=>statsController.abort();
            const prompt=settings.promptConfig;
            const summaries={
                config:p.name,
                vibes:String(settings.vibeLibrary?.length||0),
                resources:prompt?.mode==='external'?'世界书':prompt?.mode==='builtin'
                    ?promptPresetOptions.find(([value])=>value===(prompt.preset??'character'))?.[1]:undefined,
            };
            for(const [id,label,icon] of sections){
                const row=node('button',undefined,'ika-overview-row');row.type='button';row.dataset.destination=id;row.setAttribute('aria-label',label);
                const symbol=node('i',undefined,`fa-solid fa-${icon}`);symbol.setAttribute('aria-hidden','true');
                const copy=node('span',undefined,'ika-overview-copy');
                copy.append(node('strong',label));
                let badge;
                const showSummary=text=>{
                    if(statsController.signal.aborted)return;
                    if(!badge){badge=node('small');copy.append(badge);}
                    badge.textContent=text;badge.title=text;
                    row.setAttribute('aria-description',text);
                };
                if(summaries[id])showSummary(summaries[id]);
                if(id==='generation' && directKeyStatus){
                    const refreshKeyBadge=()=>directKeyStatus().then(status=>showSummary(status.ready||status.serverSaved?'已连接':'未连接')).catch(()=>showSummary('状态未知'));
                    root.onKeyChanged=refreshKeyBadge;void refreshKeyBadge();
                }
                if(id==='bindings' && characterBindings?.management?.cardBindingCounts){
                    characterBindings.management.cardBindingCounts(statsController.signal)
                        .then(({bound,total})=>showSummary(bound+'/'+total)).catch(()=>showSummary('统计不可用'));
                }
                if(id==='preferences' && checkUpdate){
                    checkUpdate(false).then(result=>showSummary(result.isUpToDate?'已是最新':'NEW!')).catch(()=>showSummary('检查失败'));
                }
                if(id==='images' && listImages){
                    listImages().then(images=>showSummary(String(images.length))).catch(()=>{
                        row.setAttribute('aria-description','图库数量暂时无法读取');
                    });
                }
                const arrow=node('span',undefined,'ika-overview-arrow');arrow.append((()=>{const i=node('i',undefined,'fa-solid fa-chevron-right');i.setAttribute('aria-hidden','true');return i;})());row.append(symbol,copy,arrow);
                row.onclick=()=>{activeTab=id;render();root.closest('.popup-content')?.scrollTo({top:0});};overview.append(row);
            }
        } else if(activeTab==='preferences') {
            const appearance=section(body,'外观');
            appearance.setAttribute('role','radiogroup');appearance.setAttribute('aria-label','外观');
            for(const [value,label] of Object.entries(uiThemes)){
                const row=node('label',undefined,'ika-theme-option'),radio=node('input');
                radio.type='radio';radio.name='ika-ui-theme';radio.value=value;row.dataset.sample=value;
                radio.onchange=()=>{
                    if(!radio.checked||!themeReady)return;
                    settings.uiTheme=value;syncAppearance();void panelSession.request();onChange();
                };
                const sample=node('span',undefined,'ika-theme-sample');sample.setAttribute('aria-hidden','true');
                row.append(radio,sample,node('span',label),node('small','✓ 当前'));appearance.append(row);
            }
            const status=node('p','','ika-theme-status');status.setAttribute('role','status');appearance.append(status);
            action(appearance,'重试外观初始化',loadAppearance).classList.add('ika-theme-retry');
            const imageControls=section(body,'聊天图片');
            field(imageControls,'图片操作布局',settings.imageControlsLayout==='overlay'?'overlay':'flat',value=>{
                settings.imageControlsLayout=value;save();onChange();
            },{options:[['flat','底部按钮'],['overlay','内嵌按钮']]});
            const migration=node('details',undefined,'ika-migration');
            migrationPage=createMigrationView({preview:migrationPreview,confirm:confirmAction,refreshSettings:panelSession.refresh});
            migration.append(node('summary','迁移画师串'),migrationPage.element);
            body.append(migration);
            pageFlush=migrationPage.settled;
            pageDispose=migrationPage.dispose;
            body.append(about);
            if(!checkedUpdates){checkedUpdates=true;void readManifest();void checkLatest();}
        } else if(activeTab==='bindings') {
            bindingPage=createCharacterBindingsView({session:characterBindings,settings,onError,confirmAction});body.append(bindingPage);
        } else if(activeTab==='generation') {
            const layout=node('div',undefined,'ika-generation-layout'),preferences=node('div',undefined,'ika-generation-column'),account=node('div',undefined,'ika-generation-column');layout.append(preferences,account);body.append(layout);
            const interaction=section(preferences,'操作');
            field(interaction,'重新生图',String(settings.rerollClicks===3?3:2),v=>{settings.rerollClicks=Number(v);save();onChange();},{options:[['2','双击'],['3','三击']]});
            field(interaction,'悬浮入口',settings.floatingEntry?'floating':'menu',v=>{settings.floatingEntry=v==='floating';floatingRerollRow.hidden=floatingOptions.hidden=!settings.floatingEntry;save();onChange();},{options:[['menu','关闭'],['floating','开启']]});
            const floatingOptions=node('div',undefined,'ika-floating-options');floatingOptions.hidden=!settings.floatingEntry;interaction.append(floatingOptions);
            const iconType=field(floatingOptions,'悬浮图标',settings.floatingIconType,v=>{settings.floatingIconType=v;paintIcon();save();onChange();},{options:[['default','默认图标'],['fontawesome','Font Awesome']]});
            const iconChoice=node('div',undefined,'ika-floating-icon-choice'),iconPreview=node('span',undefined,'ika-floating-icon-preview');floatingOptions.append(iconChoice);iconChoice.append(iconPreview);
            const paintIcon=()=>{iconType.value=settings.floatingIconType;iconChoice.hidden=settings.floatingIconType!=='fontawesome';iconPreview.replaceChildren(fontAwesomeElement(settings.floatingIcon),node('span',settings.floatingIcon.name.slice(3)));};
            action(iconChoice,'选择图标',async()=>{const selected=await chooseFloatingIcon(settings.floatingIcon);if(selected===undefined)return;if(selected===null)settings.floatingIconType='default';else{settings.floatingIcon=selected;settings.floatingIconType='fontawesome';}paintIcon();save();onChange();});paintIcon();
            const floatingRerollRow=node('label',undefined,'ika-switch-row'),floatingRerollCheck=node('input');floatingRerollRow.hidden=!settings.floatingEntry;floatingRerollCheck.type='checkbox';floatingRerollCheck.checked=!!settings.floatingReroll;floatingRerollCheck.onchange=()=>{settings.floatingReroll=floatingRerollCheck.checked;save();onChange();};floatingRerollRow.append(node('span','双击悬浮球生成最新一层所有图片'),floatingRerollCheck);interaction.append(floatingRerollRow);
            const quiet=node('label',undefined,'ika-switch-row'),quietCheck=node('input');quietCheck.type='checkbox';quietCheck.checked=!!settings.hideNonErrorNotifications;quietCheck.onchange=()=>{settings.hideNonErrorNotifications=quietCheck.checked;save();};quiet.append(node('span','隐藏非报错通知'),quietCheck);interaction.append(quiet);
            const main=section(preferences,'生成方式');
            field(main,'生成模式',settings.mode,v=>{settings.mode=v;settings.enabled=true;save();onChange(true);render();},{options:[['manual','手动'],['auto','回复后生成'],['stream','流式生成']]});
            const retry=node('label',undefined,'ika-switch-row'),retryCheck=node('input');retryCheck.type='checkbox';retryCheck.checked=!!settings.autoRetryEnabled;retryCheck.onchange=()=>{settings.autoRetryEnabled=retryCheck.checked;save();};retry.append(node('span','遇到限流自动重试'),retryCheck);main.append(retry);
            fieldHint(retryCheck,'仅 HTTP 429 限流允许重试，最多 3 次；其他错误不自动重试。');
            const connection=section(account,'连接 NovelAI');

            const custom=settings.naiConnection==='custom',epoch=renderEpoch;
            field(connection,'连接方式',custom?'custom':'official',async value=>{if(settings.naiConnection===value)return;await saving;await panelSession.flush();settings.naiConnection=value;settings.connectionRevision=(settings.connectionRevision||0)+1;await save();render();},{options:[['official','官方 NovelAI'],['custom','自定义 NovelAI 兼容接口']]});
            let generationURL,generationURLMode,encodeURL,encodeURLMode,updateEndpointPreview;
            if(custom){
                connection.append(node('p','适用于 NovelAI 原生兼容接口。可填写基础地址或完整生图端点。模型、Vibe、额度及调用频率以站点说明为准。使用公益站时，建议关闭自动生图和自动重试，少量提交任务，并按站方要求控制节奏。','ika-muted'));
                generationURL=field(connection,'自定义 API 地址',settings.customGenerationURL,()=>{});
                generationURL.placeholder='https://example.com/v1 或完整端点';
                generationURLMode=field(connection,'生图 URL 处理',settings.customGenerationURLMode||'auto',()=>{},{options:[['auto','自动补全 NovelAI 路径（推荐）'],['exact','原样使用所填地址（高级）']]});
            }
            const key=field(connection,'API Key','',()=>{},{type:'password'});key.autocomplete='new-password';key.placeholder=custom?'输入完整 Bearer Token（不含 Bearer 前缀）':'输入你的 NovelAI Key';
            if(custom){
                encodeURLMode=field(connection,'Vibe 在线编码地址',settings.customEncodeURLMode||'derived',()=>{},{options:[['derived','跟随生图地址自动推导（推荐）'],['manual','自定义 URL 或追加路径'],['disabled','禁用在线编码']]});
                encodeURL=field(connection,'Vibe 自定义 URL 或追加路径',settings.customEncodeURL,()=>{});encodeURL.placeholder='完整 URL、/站点根路径或相对追加路径';
                updateEndpointPreview=()=>{
                    encodeURL.closest('.ika-field').hidden=encodeURLMode.value!=='manual';
                };
                generationURL.addEventListener('input',updateEndpointPreview);
                generationURLMode.addEventListener('change',updateEndpointPreview);
                encodeURLMode.addEventListener('change',updateEndpointPreview);
                encodeURL.addEventListener('input',updateEndpointPreview);
                updateEndpointPreview();
            }
            const keyBox=node('span',undefined,'ika-key-input');
            key.before(keyBox);keyBox.append(key);
            const eye=node('button',undefined,'ika-key-eye');eye.type='button';keyBox.append(eye);
            const keyState=node('p','检查中…','ika-muted');keyState.setAttribute('role','status');connection.append(keyState);
            const emptyHint=key.placeholder;
            let keyRevision=0,revealRevision=0,showingSaved=false,saving=null;
            function showKey(visible){
                key.type=visible?'text':'password';
                eye.setAttribute('aria-label',visible?'隐藏 API Key':'显示 API Key');
                eye.setAttribute('aria-pressed',String(visible));
                const icon=node('i',undefined,visible?'fa-solid fa-eye-slash':'fa-solid fa-eye');
                icon.setAttribute('aria-hidden','true');eye.replaceChildren(icon);
            }
            showKey(false);
            key.addEventListener('input',()=>{revealRevision++;showingSaved=false;});
            eye.onclick=safe(async()=>{
                const revision=++revealRevision;
                if(key.type==='text'){
                    if(showingSaved)key.value='';
                    showingSaved=false;showKey(false);return;
                }
                if(!key.value){
                    const value=await readConnectionKey();
                    if(revision!==revealRevision||!key.isConnected||epoch!==renderEpoch)return;
                    if(!value){keyState.hidden=false;keyState.textContent='没有可显示的 Key。若酒馆限制读取，请在当前设备填写并保存。';return;}
                    key.value=value;showingSaved=true;
                }
                showKey(true);
            });
            const updateKeyState=async()=>{
                const revision=++keyRevision,status=await directKeyStatus();
                if(epoch!==renderEpoch||revision!==keyRevision)return;
                key.placeholder=status.ready||status.serverSaved?'••••••••••••':emptyHint;
                keyState.textContent=status.ready?'Key 已就绪':status.serverSaved?'':'未设置 Key';
                keyState.hidden=!keyState.textContent;
            };
            safe(updateKeyState)();
            root.onKeyChanged=safe(async()=>{
                revealRevision++;
                if(showingSaved){key.value='';showingSaved=false;showKey(false);}
                await updateKeyState();
            });
            const saveConnection=async()=>{
                const input=key.value.trim();
                if(custom)await saveCustomConnection({input,generationURL:generationURL.value,encodeURL:encodeURL.value,generationURLMode:generationURLMode.value,encodeURLMode:encodeURLMode.value,confirmCrossOrigin:confirmCustomVibeOrigin});
                else await saveKey(input);
                key.value='';showingSaved=false;showKey(false);
                panelSession.refresh();await updateKeyState();
            };
            action(connection,'保存',async()=>{
                revealRevision++;connection.inert=true;
                try{saving=saveConnection();await saving;}
                finally{saving=null;connection.inert=false;}
            },true);
            pageFlush=async()=>{await saving;};
            pageDispose=()=>{revealRevision++;key.value='';showKey(false);};

            const queue=section(account,'共享 Key 排队');
            account.insertBefore(queue,connection);
            const queueToggle=node('label',undefined,'ika-switch-row'),queueCheck=node('input');queueCheck.type='checkbox';queueCheck.checked=settings.cloudQueue;queueCheck.onchange=()=>{settings.cloudQueue=queueCheck.checked;save();};queueToggle.append(node('span','启用云端排队'),queueCheck);queue.append(queueToggle);
            fieldHint(queueCheck,'仅协调使用同一队列服务地址的生图请求。官网、其他插件或不同队列的请求不受保护，仍可能发生占线。');
            field(queue,'队列服务地址',settings.queueUrl,v=>{settings.queueUrl=v.trim();save();}).placeholder='https://miao-image-queue.savlu329.workers.dev';
            const queueDocs=node('a','自行部署云队列服务');queueDocs.href='https://github.com/16concorde/Meow-Text-to-Image/blob/main/docs/QUEUE.md#cloudflare-workers-部署';queueDocs.target='_blank';queueDocs.rel='noopener noreferrer';queue.append(queueDocs);
            const status=node('p','尚未测试队列连接','ika-muted');queue.append(status);
            action(queue,'测试连接',async()=>{try{validateQueueURL(settings.queueUrl);await queueStatus();status.textContent='队列连接正常';}catch(error){status.textContent='队列连接失败';throw error;}});
        } else if(activeTab==='config') {
            const profiles=section(body,'编辑配置');profiles.classList.add('ika-profile-section');
            const strategy=section(body,'配置选择');strategy.classList.add('ika-profile-selection');
            const selectionFields=node('div',undefined,'ika-section-pair ika-selection-fields');strategy.append(selectionFields);
            const selectionMode=field(selectionFields,'选择方式',settings.profileSelectionMode,value=>{settings.profileSelectionMode=value;save();render();},{options:[['single','单个配置'],['random','多个配置（每张图随机）']]});selectionMode.dataset.profileFocus='selection-mode';
            const multiple=settings.profileSelectionMode==='random';
            if(multiple){
                strategy.append(node('p','每张图片从已选配置中随机使用一个。','ika-muted'));
                if(settings.randomProfileIds.length<2){const warning=node('p','请至少选择 2 个配置；选择完成前，普通图片暂不能生成。','ika-profile-warning');warning.setAttribute('role','status');strategy.append(warning);}
            }
            const eggProfile=field(selectionFields,'为最后一张图（彩蛋）单独指定配置',settings.eggProfileEnabled?settings.eggProfileId:'',value=>{
                settings.eggProfileEnabled=Boolean(value);
                if(value)settings.eggProfileId=value;
                save();
            },{options:[['','不单独指定'],...settings.profiles.map(profile=>[profile.id,profile.name])]});
            eggProfile.dataset.profileFocus='egg-profile';
            const workspace=node('div',undefined,'ika-config-workspace');body.append(workspace);
            const prompts=section(workspace,'当前编辑：'+p.name);
            const editing=prompts.querySelector('h3');
            const actions=node('div',undefined,'ika-actions ika-profile-actions');profiles.append(actions);
            action(actions,'新增配置',()=>{let number=1;while(settings.profiles.some(profile=>profile.name===`新配置 ${number}`))number++;settings.profiles.push({...structuredClone(defaults),name:`新配置 ${number}`,vibes:[]});settings.active=settings.profiles.length-1;save();render();},true);
            action(actions,'复制配置',()=>{const copy={...normalizeProfile(structuredClone(p)),name:p.name+' · 副本'};delete copy.id;delete copy.preview;settings.profiles.push(copy);settings.active=settings.profiles.length-1;save();render();});
            action(actions,'删除配置',()=>deleteProfiles([p.id])).disabled=settings.profiles.length===1;
            action(actions,batchExport?'完成多选':'多选管理',()=>{batchExport=!batchExport;render();});
            if(batchExport){
                const batch=node('div',undefined,'ika-profile-export'),toolbar=node('div',undefined,'ika-actions'),choices=node('div',undefined,'ika-profile-export-choices');choices.dataset.scrollKey='profile-export';batch.append(toolbar,choices);profiles.append(batch);
                const count=node('span',undefined,'ika-selection-count'),checks=[];count.setAttribute('role','status');const update=()=>{const total=settings.profiles.filter(profile=>exportSelection.has(profile.id)).length;count.textContent=`已选 ${total} / ${settings.profiles.length} 个串${total===settings.profiles.length?' · 至少保留一个':''}`;download.disabled=total===0;remove.disabled=total===0||total===settings.profiles.length;for(const check of checks)check.closest('label').dataset.selected=String(check.checked);};
                action(toolbar,'全选',()=>{for(const profile of settings.profiles)exportSelection.add(profile.id);for(const check of checks)check.checked=true;update();});
                action(toolbar,'取消全选',()=>{exportSelection.clear();for(const check of checks)check.checked=false;update();});
                const download=action(toolbar,'导出选中串',()=>runExport(settings.profiles.filter(profile=>exportSelection.has(profile.id))),true),remove=action(toolbar,'删除选中串',()=>deleteProfiles(settings.profiles.filter(profile=>exportSelection.has(profile.id)).map(profile=>profile.id)));remove.classList.add('ika-danger');batch.prepend(count);
                for(const profile of settings.profiles){const label=node('label',undefined,'ika-switch-row'),check=node('input');check.type='checkbox';check.checked=exportSelection.has(profile.id);label.dataset.selected=String(check.checked);check.setAttribute('aria-label','勾选配置 '+profile.name);check.onchange=()=>{if(check.checked)exportSelection.add(profile.id);else exportSelection.delete(profile.id);label.dataset.selected=String(check.checked);update();};label.append(check,node('span',profile.name));choices.append(label);checks.push(check);}update();
            }
            const orderButton=action(actions,sortingProfiles?'完成排序':'排序',()=>{sortingProfiles=!sortingProfiles;render();});orderButton.setAttribute('aria-expanded',String(sortingProfiles));orderButton.setAttribute('aria-controls','ika-profile-order');
            if(sortingProfiles){
                const order=node('div',undefined,'ika-profile-order');order.dataset.scrollKey='profile-order';order.id='ika-profile-order';order.setAttribute('role','list');order.setAttribute('aria-label','配置排序');profiles.append(order);
                bindProfileOrderDrag(order,(source,target)=>safe(async()=>{
                    await pageFlush();
                    if(!order.isConnected)return;
                    const from=settings.profiles.findIndex(profile=>profile.id===source);
                    const to=settings.profiles.findIndex(profile=>profile.id===target);
                    if(to>=0&&moveProfile(settings,source,to-from)){save();render();}
                })());
                settings.profiles.forEach((profile,index)=>{const row=node('div',undefined,'ika-order-row');row.dataset.profileId=profile.id;row.dataset.active=String(profile===p);row.setAttribute('role','listitem');
                    const handle=node('span',undefined,'ika-order-handle'),grip=node('i',undefined,'fa-solid fa-grip-vertical');
                    grip.setAttribute('aria-hidden','true');handle.title='拖动排序';handle.append(grip,profile.name);row.append(handle);order.append(row);
                    for(const [offset,label,symbol] of [[-1,'上移','↑'],[1,'下移','↓']]){const control=action(row,symbol,()=>{if(!moveProfile(settings,profile.id,offset))return;save();render();const next=[...root.querySelectorAll('.ika-order-row')].find(item=>item.dataset.profileId===profile.id);(next?.querySelector(`[data-direction="${offset}"]:not(:disabled)`)||next?.querySelector('button:not(:disabled)'))?.focus();});control.dataset.direction=String(offset);control.setAttribute('aria-label',label+'配置 '+profile.name);control.title=label;control.disabled=offset<0?index===0:index===settings.profiles.length-1;}
                });
            }
            const samples=node('section',undefined,'ika-profile-samples'),sampleHeading=node('div',undefined,'ika-section-toolbar');sampleHeading.append(node('h3','当前配置例图'));
            const sampleActions=node('div',undefined,'ika-actions ika-sample-actions');sampleHeading.append(sampleActions);
            const refreshSample=node('button','刷新例图','ika-button');refreshSample.type='button';sampleActions.append(refreshSample);samples.append(sampleHeading);
            const enlargeSample=node('button','放大例图','ika-button');enlargeSample.type='button';enlargeSample.disabled=!p.preview?.url;sampleActions.append(enlargeSample);
            enlargeSample.onclick=safe(async()=>{if(!p.preview?.url)return;enlargeSample.disabled=true;try{await openImage(p.preview.url);}finally{paintPreviews();}});
            const gallery=node('div',undefined,'ika-sample-gallery'),views=[];gallery.dataset.scrollKey='profile-gallery';gallery.setAttribute('role','group');gallery.setAttribute('aria-label','配置例图选择');samples.append(gallery);strategy.append(samples);
            gallery.addEventListener('scroll',()=>{memory.galleryTop=gallery.scrollTop;},{passive:true});
            const paintNames=()=>{editing.textContent='当前编辑：'+p.name;eggProfile.options[settings.profiles.indexOf(p)+1].textContent=p.name;for(const view of views){
                const selected=multiple?settings.randomProfileIds.includes(view.profile.id):view.profile===p;
                view.name.textContent=view.profile.name;
                if(selected)view.name.prepend(fontAwesomeElement(defaultFontAwesomeIcon),' ');
                view.image.alt=view.profile.name+' 例图';
                view.tile.setAttribute('aria-label',(multiple?'选择生图配置 ':'选择配置 ')+view.profile.name);view.tile.setAttribute('aria-pressed',String(selected));
                view.edit?.setAttribute('aria-label','编辑配置 '+view.profile.name);
            }};
            for(const profile of settings.profiles){
                const card=node('article',undefined,'ika-sample-card'),tile=node('button',undefined,'ika-sample-tile');tile.type='button';tile.dataset.profileFocus='select:'+profile.id;card.dataset.editing=String(profile===p);card.dataset.multiple=String(multiple);
                const visual=node('div',undefined,'ika-sample-visual'),image=previousImages.get(tile.dataset.profileFocus)||node('img'),empty=node('span','暂无例图','ika-muted'),status=node('small','','ika-sample-status');image.loading='lazy';visual.append(image,empty,status);
                const name=node('span',undefined,'ika-sample-name');tile.append(visual,name);card.append(tile);gallery.append(card);
                bindButtonPress(tile,()=>{tile.focus({preventScroll:true});if(multiple){settings.randomProfileIds=settings.randomProfileIds.includes(profile.id)?settings.randomProfileIds.filter(id=>id!==profile.id):[...settings.randomProfileIds,profile.id];}else settings.active=settings.profiles.indexOf(profile);save();render();});
                let edit;if(multiple){edit=node('button',undefined,'ika-sample-edit');edit.type='button';edit.title=profile===p?'当前编辑':'编辑此配置';edit.dataset.profileFocus='edit:'+profile.id;if(profile===p)edit.setAttribute('aria-current','true');const icon=node('i',undefined,'fa-solid fa-pencil');icon.setAttribute('aria-hidden','true');edit.append(icon);card.append(edit);bindButtonPress(edit,()=>{edit.focus({preventScroll:true});settings.active=settings.profiles.indexOf(profile);save();render();});}
                const view={profile,tile,name,image,empty,status,edit,boundURL:image.dataset.ikaOriginalUrl};view.watchImage=image=>{image.onerror=()=>{if(view.image!==image||image.dataset.ikaOriginalUrl!==view.boundURL)return;view.failedURL=view.boundURL;image.hidden=true;empty.hidden=false;empty.textContent='图片不存在';};};view.watchImage(image);views.push(view);
            }
            paintNames();
            const promptDetails=node('details',undefined,'ika-sample-prompt');promptDetails.append(node('summary','例图提示词'));samples.append(promptDetails);
            const samplePrompt=field(promptDetails,'通用提示词',samplePromptDraft??settings.samplePrompt,value=>{if(!value.trim())throw Error('请填写例图提示词');samplePromptDraft=value;memory.samplePromptDraft=value;settings.samplePrompt=value.trim();save();},{type:'textarea'});samplePrompt.setAttribute('aria-label','例图提示词');
            commitPage=async()=>{if(!samplePrompt.value.trim())throw Error('请填写例图提示词');settings.samplePrompt=samplePrompt.value.trim();samplePromptDraft=undefined;delete memory.samplePromptDraft;save();};
            refreshSample.onclick=safe(async()=>{if(getPreviewState(p).busy)return;await pageFlush();void refreshProfilePreview(p,{ifChanged:getPreviewState(p).needsSave});});
            paintPreviews=()=>{for(const view of views){const state=getPreviewState(view.profile);const failed=!!state.url&&view.failedURL===state.url;view.image.hidden=!state.url||failed;view.empty.hidden=!!state.url&&!failed;view.empty.textContent=failed?'图片不存在':'暂无例图';if(state.url&&!failed){if(view.boundURL!==state.url){const image=node('img');image.alt=view.image.alt;view.image.replaceWith(image);view.image=image;view.watchImage(image);}view.boundURL=state.url;bindImage(view.image,state.url,{lazy:true});}view.status.textContent=state.status;view.status.hidden=!state.status;}const state=getPreviewState(p);enlargeSample.disabled=!state.url;refreshSample.disabled=state.busy;refreshSample.textContent=state.busy?state.status:state.needsSave?'查证例图保存':'刷新例图';};paintPreviews();
            field(prompts,'配置名称',p.name,v=>{p.name=v;paintNames();save();});
            const modelOptions=models.some(([id])=>id===p.model)?models:[[p.model,p.model],...models];
            field(prompts,'NovelAI 模型',p.model,v=>{p.model=v;p.qualityPreset=resolvePresetId(v,'quality',p.qualityPreset);p.ucPreset=resolvePresetId(v,'uc',p.ucPreset);save();render();},{options:modelOptions});
            const presetBox=node('div',undefined,'ika-prompt-presets');prompts.append(presetBox);
            const presetNames={standard:'Standard',light:'Light',heavy:'Heavy',furryFocus:'Furry Focus',humanFocus:'Human Focus',none:'None'};
            for(const [kind,key,label] of [['quality','qualityPreset','质量 Tags'],['uc','ucPreset','UC 负面预设']]){
                const id=resolvePresetId(p.model,kind,p[key]??defaults[key]);
                field(presetBox,label,id,value=>{p[key]=value;save();render();},{options:novelAIPresets(p.model,kind).map(item=>[item.id,presetNames[item.id]??item.name])});
            }
            const promptUpload=node('input');promptUpload.type='file';promptUpload.accept='.json,application/json';promptUpload.hidden=true;promptUpload.dataset.miaoPromptImport=promptUpload.dataset.ikaPromptImport='true';profiles.append(promptUpload);
            const importPrompts=action(actions,'导入画师串',()=>promptUpload.click());
            const exportReady=node('div',undefined,'ika-prompt-export-ready');exportReady.hidden=true;profiles.append(exportReady);
            const runExport=async profiles=>{
                exportReady.replaceChildren();exportReady.hidden=true;
                showPreparedFile(exportReady,await exportPromptFile(profiles));
            };
            action(actions,'导出画师串',()=>runExport(p));
            promptUpload.onchange=safe(async()=>{const file=promptUpload.files?.[0];if(!file)return;importPrompts.disabled=true;try{
                const imported=await readPromptFiles(file,settings.profiles,{restorePreview:restorePromptPreview}),previous=settings.profiles[settings.active];ensureProfileIds(imported);
                const first=settings.profiles.length;settings.profiles.push(...imported);settings.active=first;
                try{await persistSettings();}catch(error){if(['unconfirmed','superseded','cancelled'].includes(error.status)){render();throw error;}settings.profiles=settings.profiles.filter(profile=>!imported.includes(profile));settings.active=Math.max(0,settings.profiles.indexOf(previous));save();throw error;}
                render();
            }finally{promptUpload.value='';importPrompts.disabled=false;}});
            const promptTabs=node('div',undefined,'ika-prompt-tabs');promptTabs.setAttribute('role','tablist');promptTabs.setAttribute('aria-label','提示词类型');prompts.append(promptTabs);
            const fields=new Map(),tabs=new Map();
            const sync=()=>{for(const [key,control] of fields){control.closest('.ika-field').hidden=key!==promptTab;tabs.get(key).setAttribute('aria-selected',String(key===promptTab));}};
            for(const [key,label] of [['positive','正面'],['negative','负面']]) {
                const tab=node('button',label);tab.type='button';tab.setAttribute('role','tab');tab.onclick=()=>{promptTab=key;sync();};promptTabs.append(tab);tabs.set(key,tab);
                const control=field(prompts,label+'提示词',p[key],v=>{p[key]=v;save();},{type:'textarea'});
                control.placeholder=key==='positive'?'风格、质量、画师':'负面标签';fields.set(key,control);
            }sync();
            const params=section(workspace,'生成参数');
            const isV5=/^nai-diffusion-5(?:-|$)/.test(p.model);
            if(!isV5){const varietyToggle=node('label',undefined,'ika-switch-row'),varietyCheck=node('input');varietyCheck.type='checkbox';varietyCheck.disabled=!supportsVarietyBoost(p.model);varietyCheck.checked=!varietyCheck.disabled&&p.varietyBoost===true;
            varietyCheck.onchange=()=>{p.varietyBoost=varietyCheck.checked;save();};varietyToggle.append(node('span','多样性 Variety+'),varietyCheck);params.append(varietyToggle);
            if(varietyCheck.disabled)fieldHint(varietyCheck,'当前模型不支持多样性');}
            field(params,'尺寸模式',p.imageSizeMode??'fixed',async value=>{p.imageSizeMode=value;await save();render();},{options:[['fixed','固定尺寸'],['ai','自适应构图']]});
            if(p.imageSizeMode==='ai'){const fallback=field(params,'失败时使用',p.imageOrientationFallback??'portrait',value=>{p.imageOrientationFallback=value;save();},{options:[['portrait','竖图 832×1216'],['landscape','横图 1216×832']]});fieldHint(fallback,'AI 为每张图选择横构图或竖构图，未成功时使用所选尺寸。');}
            const sizes=node('div',undefined,'ika-size-options');sizes.hidden=p.imageSizeMode==='ai';params.append(sizes);
            for(const preset of sizePresets){const b=action(sizes,preset.name,()=>{p.width=preset.width;p.height=preset.height;save();render();});b.append(node('small',`${preset.width}×${preset.height}`));b.classList.add('ika-size-preset');b.dataset.selected=String(p.width===preset.width&&p.height===preset.height);b.setAttribute('aria-pressed',b.dataset.selected);}
            const grid=node('div',undefined,'ika-grid');params.append(grid);
            for(const [key,label,type] of [['width','宽度','number'],['height','高度','number'],['steps','步数','number'],['scale','Guidance','number'],['guidanceRescale','Guidance Rescale','number'],['seed','种子','number'],['sampler','采样器','text'],['scheduler','噪声表','text']]){const choices=key==='sampler'?[['k_euler_ancestral','Euler Ancestral'],['k_euler','Euler'],['k_dpmpp_2m','DPM++ 2M'],['k_dpmpp_2s_ancestral','DPM++ 2S Ancestral'],['k_dpmpp_sde','DPM++ SDE']]:key==='scheduler'?[['karras','Karras'],['native','Native'],['exponential','Exponential'],['polyexponential','Polyexponential']]:null;const options=choices&&!choices.some(([id])=>id===p[key])?[[p[key],p[key]],...choices]:choices;const input=field(grid,label,p[key],v=>{p[key]=v;save();},{type,options});if(p.imageSizeMode==='ai'&&['width','height'].includes(key))input.closest('.ika-field').hidden=true;if(key==='guidanceRescale'){input.min='0';input.max='1';input.step='0.01';input.disabled=!supportsGuidanceRescale(p.model);}}
            if(!isV5){const vibeToggle=node('label',undefined,'ika-switch-row'),vibeCheck=node('input');vibeCheck.type='checkbox';
            vibeCheck.disabled=!vibeModelKeys[p.model];vibeCheck.checked=!vibeCheck.disabled&&p.vibeEnabled!==false;
            vibeCheck.onchange=()=>{p.vibeEnabled=vibeCheck.checked;save();render();};vibeToggle.append(node('span','启用 Vibe'),vibeCheck);body.append(vibeToggle);
            if(vibeCheck.disabled)fieldHint(vibeCheck,'当前模型不支持 Vibe');}
            if(!isV5&&vibeModelKeys[p.model]&&p.vibeEnabled!==false){
                const vibes=section(body,'Vibe');
                field(vibes,'使用方式',p.vibeMode??'multiple',value=>{
                    if(value==='multiple'&&(p.vibes||[]).length>4){render();throw Error('当前候选超过 4 个，请先减少勾选，再切换「多个」');}
                    p.vibeMode=value;save();render();
                },{options:[['random','随机 1 个'],['multiple','多个（最多 4 个）']]});
                const choices=node('div',undefined,'ika-vibe-choices');vibes.append(choices);profileVibes(choices,p);
            }
        } else if(activeTab==='vibes') {
            if(vibeWorkspace){const view=createVibeEncodingView({draft:memory.vibeDraft,settings,keyStatus:directKeyStatus,findEncoding:findVibeEncoding,encode:encodeVibe,retrySave:retryVibeSave,pendingSave:getVibeSaveState,onSaved:item=>{selectedVibeId=item?.id;vibeWorkspace=false;panelSession.refresh();render();},onBack:async()=>{await pageFlush();vibeWorkspace=false;render();}});body.append(view.element);pageFlush=view.flush;pageDispose=view.dispose;}else{
            const manage=section(body,'Vibe');
            const guide=node('a','Vibe 文档');guide.href='https://github.com/16concorde/Meow-Text-to-Image/blob/main/docs/VIBE.md';guide.target='_blank';guide.rel='noopener';manage.append(guide);
            const upload=node('input');upload.type='file';upload.accept='.zip,.naiv4vibe,.naiv4vibeBundle,.json,image/png,image/jpeg,image/webp';upload.multiple=true;upload.hidden=true;upload.dataset.miaoVibeImport=upload.dataset.ikaVibeImport='true';manage.append(upload);
            const actions=node('div',undefined,'ika-actions');manage.append(actions);
            manage.append(node('p','支持多选文件或导入 ZIP；可勾选多个 Vibe 打包导出。','ika-muted'));
            const status=node('p',getVibeSaveState()?'保存尚未确认，请检查保存结果':'','ika-muted');status.setAttribute('role','status');manage.append(status);
            const exportReady=node('div',undefined,'ika-prompt-export-ready');exportReady.hidden=true;manage.append(exportReady);
            const list=node('div',undefined,'ika-vibe-list');manage.append(list);
            let revision=0;
            const refresh=async(fresh=false)=>{
                const current=++revision,scrollTop=list.querySelector('[data-scroll-key]')?.scrollTop||0;
                list.replaceChildren(node('p','读取中…','ika-muted'));
                try{
                    const items=await listVibes();if(current!==revision||epoch!==renderEpoch)return;list.replaceChildren();
                    for(const id of vibeSelection)if(!items.some(item=>item.id===id))vibeSelection.delete(id);
                    if(!items.length)list.append(node('p','暂无 Vibe','ika-muted'));
                    if(batchVibes){
                        const batch=node('div',undefined,'ika-profile-export ika-vibe-export'),toolbar=node('div',undefined,'ika-actions'),choices=node('div',undefined,'ika-profile-export-choices');choices.dataset.scrollKey='vibe-export';
                        const count=node('span',undefined,'ika-selection-count'),checks=[];count.setAttribute('role','status');batch.append(count,toolbar,choices);list.append(batch);
                        const update=()=>{count.textContent=`已选 ${vibeSelection.size} / ${items.length} 个 Vibe`;download.disabled=!vibeSelection.size||vibeTransferBusy;for(const check of checks)check.closest('label').dataset.selected=String(check.checked);};
                        action(toolbar,'全选',()=>{for(const item of items)vibeSelection.add(item.id);for(const check of checks)check.checked=true;update();});
                        action(toolbar,'取消全选',()=>{vibeSelection.clear();for(const check of checks)check.checked=false;update();});
                        const download=action(toolbar,'导出选中 Vibe',async()=>{
                            if(vibeTransferBusy)return;
                            const ids=items.filter(item=>vibeSelection.has(item.id)).map(item=>item.id);vibeTransferBusy=true;status.textContent='正在打包 Vibe…';exportReady.hidden=true;importButton.disabled=true;
                            try{showPreparedFile(exportReady,await exportVibeFiles(ids));status.textContent=`已打包 ${ids.length} 个 Vibe`;}
                            catch(error){status.textContent=error.message;throw error;}
                            finally{vibeTransferBusy=false;importButton.disabled=false;if(epoch!==renderEpoch&&activeTab==='vibes')render();else await refresh();}
                        },true);
                        for(const item of items){const label=node('label',undefined,'ika-switch-row'),check=node('input');check.type='checkbox';check.checked=vibeSelection.has(item.id);check.setAttribute('aria-label','勾选 Vibe '+item.name);check.onchange=()=>{if(check.checked)vibeSelection.add(item.id);else vibeSelection.delete(item.id);update();};label.append(check,node('span',item.name));choices.append(label);checks.push(check);}update();choices.scrollTop=scrollTop;
                    }
                    if(items.length){if(!items.some(item=>item.id===selectedVibeId))selectedVibeId=items[0].id;field(list,'当前 Vibe',selectedVibeId,value=>{selectedVibeId=value;refresh();},{options:items.map(item=>[item.id,item.name])});}
                    for(let item of items.filter(item=>item.id===selectedVibeId)){
                        try{item=await getVibePreview(item.id,{fresh});panelSession.refresh();}catch(error){status.textContent='预览读取失败，可重试／查证：'+error.message;}if(current!==revision||epoch!==renderEpoch)return;
                        const card=node('section',undefined,'ika-vibe-item');
                        const preview=node('div',undefined,'ika-vibe-preview');preview.dataset.state=item.hasImage?'image':item.variants.length?'encoding-only':'empty';const placeholder=node('span',item.variants.length&&!item.hasImage?'仅编码，无预览':item.hasImage?'预览不可用':'无原图与当前模型编码','ika-vibe-placeholder');const imageIcon=node('i',undefined,'fa-solid fa-image');imageIcon.setAttribute('aria-hidden','true');placeholder.prepend(imageIcon);preview.append(placeholder);card.append(preview);if(item.thumbnail){const image=node('img');image.alt=item.name;image.loading='lazy';image.onload=()=>placeholder.hidden=true;image.onerror=()=>{image.remove();placeholder.hidden=false;};image.src=item.thumbnail;preview.append(image);}
                        field(card,'名称',item.name,async value=>{if(!value.trim())throw Error('Vibe 名称不可为空');await renameVibe({id:item.id,name:value});panelSession.refresh();});
                        const summary=node('p',item.variants.length?item.variants.map(v=>`${v.model} · ${v.information}`).join(' / '):'尚未编码','ika-muted');card.append(summary);
                        action(card,'删除 Vibe',async()=>{if(await deleteVibe(item.id))await refresh();});list.append(card);
                    }
                }catch(error){list.replaceChildren(node('p',error.message,'ika-muted'));}
            };
            upload.onchange=safe(async()=>{
                const files=Array.from(upload.files||[]);upload.value='';if(!files.length||vibeTransferBusy)return;
                vibeTransferBusy=true;importButton.disabled=true;status.textContent='正在导入 Vibe…';
                try{const imported=await importVibeFiles(files,{intent:'finished'});if(imported?.length)selectedVibeId=imported.at(-1).id;status.textContent=`已导入 ${imported.length} 个 Vibe`;}
                catch(error){status.textContent=error.message;recovery.hidden=!getVibeSaveState();throw error;}
                finally{vibeTransferBusy=false;importButton.disabled=false;if(epoch!==renderEpoch&&activeTab==='vibes')render();else await refresh();}
            });
            const importButton=action(actions,'导入 Vibe',()=>upload.click(),true);importButton.disabled=vibeTransferBusy;
            action(actions,'Vibe 编码',()=>{vibeWorkspace=true;render();});const recovery=action(manage,'检查保存结果',async()=>{await retryVibeSave();panelSession.refresh();recovery.hidden=!getVibeSaveState();status.textContent='保存已确认';await refresh();});recovery.hidden=!getVibeSaveState();
            const batchButton=action(actions,batchVibes?'完成多选':'批量导出 Vibe',async()=>{batchVibes=!batchVibes;batchButton.textContent=batchVibes?'完成多选':'批量导出 Vibe';await refresh();});action(actions,'刷新列表',()=>refresh(true));
            refresh();}
        } else if(activeTab==='resources') {
            const promptPair=node('div',undefined,'ika-section-pair');body.append(promptPair);
            const resources=section(promptPair,'提示词来源');
            if(!settings.promptConfig){resources.append(node('p','提示词配置尚未保存，请重新加载后重试；原设置保留。'));}else{
            const status=node('p','','ika-muted');status.setAttribute('role','status');resources.append(status);
            const reload=action(resources,'读取最新配置',async()=>{memory.promptRecovery=[...body.querySelectorAll('input:not([type=file]),textarea')].map(n=>({label:n.getAttribute('aria-label')||n.closest('label')?.textContent||n.id,value:n.type==='checkbox'?n.checked:n.value}));await reloadPromptConfig();render();});reload.hidden=true;
            root.onPromptExternal=()=>{status.textContent='提示词已在其他页面更改；当前草稿保留，可读取最新配置。';reload.hidden=false;};
            if(memory.promptRecovery){const recovery=node('details');recovery.append(node('summary','读取前的本页草稿'));const draft=node('textarea');draft.readOnly=true;draft.value=JSON.stringify(memory.promptRecovery,null,2);draft.setAttribute('aria-label','恢复草稿');recovery.append(draft);resources.append(recovery);}
            let parametersView,modulesView,captureDraft;const retryPublish=action(resources,'重试提示词更新',()=>savePanelPrompt(settings.promptConfig));retryPublish.hidden=true;
            const savePanelPrompt=async(next,options)=>{const visible=!options?.silentChoice;if(visible)retryPublish.hidden=true;try{await savePromptConfig(next,options);await parametersView?.refresh();modulesView?.refresh({published:true});if(visible)status.textContent='';}catch(error){if(visible){status.textContent=error.message;retryPublish.hidden=error.stage!=='publish';}throw error;}};
            const source=field(resources,'来源',settings.promptConfig.mode,async value=>{try{await pageFlush();await savePanelPrompt({...settings.promptConfig,mode:value},{paths:[['mode']]});render();}catch(error){source.value=settings.promptConfig.mode;onError(error);}},{options:[['builtin','使用内置提示词'],['external','使用外部世界书']]});
            if(settings.promptConfig.mode==='builtin'&&settings.promptConfig.treeRevision!==5)resources.append(node('p','旧提示词存在升级冲突，原配置保留；请核对自定义正文后重试。','ika-notice'));
            if(settings.promptConfig.mode==='builtin'&&settings.promptConfig.treeRevision===5){
                const preset=field(resources,'内置提示词',settings.promptConfig.preset ?? 'character',async value=>{
                    preset.disabled=true;
                    try {
                        await pageFlush();
                        await savePanelPrompt({...settings.promptConfig,preset:value},{paths:[['preset']]});
                    } finally {
                        preset.value=settings.promptConfig.preset ?? 'character';
                        preset.disabled=false;
                    }
                },{options:promptPresetOptions});
                const placement=node('div',undefined,'ika-prompt-fields');resources.append(placement);
                const depth=field(placement,'注入深度',String(settings.promptConfig.injection.depth),()=>{});depth.type='number';depth.min='0';depth.max=String(promptPlacementCapabilities.limits.maxDepth);depth.step='1';

                const placementDraft=createPromptAutosave({onError:error=>{status.textContent=error.message;depth.setAttribute('aria-invalid','true');},run:async()=>{if(!/^\d+$/.test(depth.value))throw Error('注入深度需为 0～10000 的整数');const value=Number(depth.value);if(value!==settings.promptConfig.injection.depth)await savePanelPrompt({...settings.promptConfig,injection:{...settings.promptConfig.injection,depth:value}});}});depth.oninput=placementDraft.schedule;depth.onchange=()=>{void placementDraft.flush().catch(error=>{status.textContent=error.message;});};
                parametersView=createPromptParametersView({read:readPromptParameters,save:async(values)=>{const result=await savePromptParameters(values);modulesView?.refresh();return result;},onError});promptPair.append(parametersView.element);
                const switches=node('div',undefined,'ika-base-switches');parametersView.element.append(switches);
                for(const [label,id] of [['使用同人角色','fan'],['开启彩蛋','egg']]){
                    const row=node('div',undefined,'ika-base-switch-row'),wrap=node('label',undefined,'ika-prompt-switch'),control=node('input');control.type='checkbox';control.setAttribute('role','switch');control.setAttribute('aria-label',label);control.checked=id==='fan'?settings.promptConfig.flags.fan:settings.promptConfig.enabledById.egg;
                    control.onchange=async()=>{try{await savePanelPrompt(id==='fan'?{...settings.promptConfig,flags:{fan:control.checked}}:{...settings.promptConfig,enabledById:{...settings.promptConfig.enabledById,egg:control.checked}},{paths:[id==='fan'?['flags','fan']:['enabledById','egg']]});}catch(error){control.checked=id==='fan'?settings.promptConfig.flags.fan:settings.promptConfig.enabledById.egg;onError(error);}};
                    wrap.append(control,node('span',undefined,'ika-prompt-switch-track'));row.append(node('span',label),wrap);switches.append(row);
                }
                promptModules=modulesView=createPromptModulesView({settings,save:savePanelPrompt,confirmAction,onError,parent:()=>root.closest('dialog')||root,expanded:memory.promptExpanded});body.append(modulesView);
                const oldDispose=pageDispose;pageDispose=()=>{oldDispose();placementDraft.dispose();parametersView.dispose();modulesView.dispose();};
                pageFlush=async()=>{await placementDraft.flush();await parametersView.commit();await modulesView.commit();await captureDraft?.flush();};
            }
            const capture=section(body,'捕捉标签'),start=field(capture,'起始标签',settings.startTag,()=>{}),end=field(capture,'结束标签',settings.endTag,()=>{});start.placeholder='image###';end.placeholder='###';
            if(settings.promptConfig.mode==='builtin')action(capture,'重新导入正则',reinstallRegex);
            const sample=node('pre',undefined,'ika-capture-sample'),captureStatus=node('p','','ika-muted');captureStatus.id='ika-capture-status';captureStatus.setAttribute('role','status');capture.append(sample,captureStatus);start.setAttribute('aria-describedby',captureStatus.id);end.setAttribute('aria-describedby',captureStatus.id);
            captureDraft=createPromptAutosave({onError:error=>{captureStatus.textContent=error.message;start.setAttribute('aria-invalid','true');end.setAttribute('aria-invalid','true');},run:async()=>{if(start.value!==settings.startTag||end.value!==settings.endTag){await saveCapture(start.value,end.value);start.removeAttribute('aria-invalid');end.removeAttribute('aria-invalid');captureStatus.textContent='';}}});
            const updateSample=()=>{sample.textContent=start.value+'\nprompt\n'+end.value;captureDraft.schedule();};
            for(const input of [start,end]){input.addEventListener('input',updateSample);input.addEventListener('compositionstart',captureDraft.compositionStart);input.addEventListener('compositionend',captureDraft.compositionEnd);}
            sample.textContent=start.value+'\nprompt\n'+end.value;
            const previousFlush=pageFlush;pageFlush=async()=>{await previousFlush();await captureDraft.flush();};const previousDispose=pageDispose;pageDispose=()=>{previousDispose();captureDraft.dispose();};commitPage=pageFlush;
            }
        }
        if(activeTab==='images') {
            const galleryPair=node('div',undefined,'ika-section-pair');body.append(galleryPair);
            const storage=section(galleryPair,'存储');
            field(storage,'新图片存储格式',settings.storageFormat==='jpg'?'jpg':'png',async value=>{settings.storageFormat=value;await save();},{options:[['png','PNG'],['jpg','JPG']]});
            const location=imageStorage.location();
            const storageHint=node('p','推荐将图片储存到本地文件夹中，如本地存储空间紧张时，才推荐将图片储存在浏览器中。');
            storageHint.hidden=location!=='browser';
            field(storage,'当前设备的存储位置',location,async value=>{await imageStorage.setLocation(value);storageHint.hidden=value!=='browser';},{options:[['folder','酒馆文件夹'],['browser','当前浏览器']]});
            storage.append(storageHint);
            commitPage=async()=>{};
            const cleanup=section(galleryPair,'历史图片');
            let selection=[],allImages=[],folderEpoch=0,resetGalleryHeight=false;
            const folders=node('nav',undefined,'ika-folder-browser');folders.setAttribute('aria-label','图片文件夹');
            const paintFolders=()=>{
                folders.replaceChildren();const view=browseArchive(allImages,selection);images=view.items;
                const enter=path=>{selection=path;page=0;resetGalleryHeight=true;selected.clear();selectedImages.clear();paintFolders();draw();};
                const picker=(label,value,kind,items)=>{
                    const trigger=node('button',label+'：'+value+' ▾','ika-button');trigger.type='button';folders.append(trigger);bindButtonPress(trigger,safe(async()=>{
                        trigger.setAttribute('aria-expanded','true');
                        try{await showArchivePicker({parent:root.closest('dialog'),title:label==='角色'?'选择角色分类':'选择聊天',items,selected:selection,onSelect:path=>{enter(path);root.querySelector('[data-archive-picker='+kind+']')?.focus({preventScroll:true});}});}
                        finally{trigger.setAttribute('aria-expanded','false');}
                    }));trigger.classList.add('ika-archive-trigger');trigger.dataset.archivePicker=kind;trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');
                };
                picker('角色',view.crumbs[0]?.label||'全部图片','cards',[{label:'全部图片',path:[],count:allImages.length},...browseArchive(allImages).children]);
                if(selection.length&& !selection[0].startsWith('@')){
                    const card=browseArchive(allImages,selection.slice(0,1));
                    picker('聊天',view.crumbs[1]?.label||'全部聊天','chats',[{label:'全部聊天',path:selection.slice(0,1),count:card.items.length},...card.children]);
                }
            };
            cleanup.append(folders);
            const controls=node('div',undefined,'ika-actions ika-gallery-tools');cleanup.append(controls);
            const selected=new Set(),selectedImages=new Set();let images=[],page=0,multiSelect=false;
            const imageControls=node('div',undefined,'ika-history-selection');cleanup.append(imageControls);
            const selectionCount=node('span','已选 0 张','ika-muted');imageControls.append(selectionCount);
            const removeSelected=node('button','删除选中图片','ika-button');removeSelected.type='button';removeSelected.disabled=true;imageControls.append(removeSelected);
            bindButtonPress(removeSelected,safe(async()=>{if(removeSelected.disabled)return;removeSelected.disabled=true;try{if(await deleteImages(null,[...selectedImages]))await refresh();}finally{updateSelection();}}));
            const downloadSelected=node('button','下载选中图片','ika-button');downloadSelected.type='button';downloadSelected.disabled=true;imageControls.insertBefore(downloadSelected,removeSelected);
            let downloading=false;
            downloadSelected.onclick=safe(async()=>{if(downloading)return;downloading=true;downloadSelected.textContent='正在下载…';updateSelection();try{await downloadImages(images.filter(image=>selectedImages.has(image.url)));}finally{downloading=false;downloadSelected.textContent='下载选中图片';updateSelection();}});
            action(imageControls,'取消选择',()=>{multiSelect=false;selectedImages.clear();selected.clear();draw();});
            const updateSelection=()=>{imageControls.hidden=!multiSelect;multiButton.hidden=multiSelect;selectionCount.textContent=`已选 ${selectedImages.size} 张`;removeSelected.disabled=!selectedImages.size;downloadSelected.disabled=downloading||!selectedImages.size;};
            const list=node('div',undefined,'ika-history-list');list.setAttribute('aria-live','polite');body.append(list);

            let drawRevision=0;
            const draw=()=>{
                const top=body.scrollTop,height=resetGalleryHeight?0:list.getBoundingClientRect().height,revision=++drawRevision,fragment=document.createDocumentFragment();list.style.minHeight=(resetGalleryHeight?0:Math.max(parseFloat(list.style.minHeight)||0,height))+'px';resetGalleryHeight=false;updateSelection();cleanDates.hidden=!multiSelect;const counts=new Map();for(const image of images)counts.set(image.day,(counts.get(image.day)||0)+1);
                const paged=pageItems(images,page);page=paged.page;
                if(!images.length)fragment.append(node('p','暂无图片','ika-muted'));
                for(const day of [...new Set(paged.items.map(i=>i.day))]){
                    const group=node('section',undefined,'ika-date-group');
                    const row=node('div',undefined,'ika-date-row'),label=node('label'),check=node('input');check.type='checkbox';check.hidden=!multiSelect;check.checked=selected.has(day);check.onchange=()=>check.checked?selected.add(day):selected.delete(day);
                    label.append(check,node('span',day),node('small',`共 ${counts.get(day)} 张`));row.append(label);
                    action(row,'清理',async()=>{if(await deleteImages(null,images.filter(i=>i.day===day).map(i=>i.url)))await refresh();});group.append(row);
                    const gallery=node('div',undefined,'ika-history-grid');
                    for(const image of paged.items.filter(i=>i.day===day)){
                        const tile=node('article',undefined,'ika-history-tile');tile.dataset.selected=String(selectedImages.has(image.url));
                        const link=node('a');link.setAttribute('role','button');link.tabIndex=0;bindButtonPress(link,safe(async()=>{if(multiSelect)return toggleImage();const scroller=root.querySelector('.ika-panel-body'),top=scroller.scrollTop;await openImage(image.url,image.name,images);if(root.isConnected){await refresh();scroller.scrollTop=top;}}));link.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();link.click();}});const thumb=node('img');thumb.alt=image.name;bindImage(thumb,image.url,{lazy:true,thumbnail:true});thumb.draggable=false;link.title=multiSelect?'选择图片':'放大查看';link.append(thumb);const caption=node('small'),inBrowser=image.source==='browser';
                        const sourceIcon=node('i',undefined,inBrowser?'fa-solid fa-window-maximize':'fa-solid fa-folder');
                        sourceIcon.title=inBrowser?'浏览器':'文件夹';sourceIcon.setAttribute('role','img');sourceIcon.setAttribute('aria-label',sourceIcon.title);
                        caption.append(sourceIcon,' · '+image.name.split('.').pop().toUpperCase());tile.append(link,caption);
                        const toggleImage=()=>{if(selectedImages.has(image.url))selectedImages.delete(image.url);else selectedImages.add(image.url);checkbox.checked=selectedImages.has(image.url);tile.dataset.selected=String(checkbox.checked);updateSelection();};
                        const pick=node('label',undefined,'ika-history-pick'),checkbox=node('input');pick.hidden=!multiSelect;checkbox.type='checkbox';checkbox.checked=selectedImages.has(image.url);checkbox.setAttribute('aria-label','选择图片 '+image.name);checkbox.onchange=()=>{if(checkbox.checked)selectedImages.add(image.url);else selectedImages.delete(image.url);tile.dataset.selected=String(checkbox.checked);updateSelection();};pick.append(checkbox);tile.append(pick);
                        gallery.append(tile);
                    }
                    group.append(gallery);fragment.append(group);
                }
                const pager=node('nav',undefined,'ika-pager');pager.setAttribute('aria-label','图片分页');
                action(pager,'上一页',()=>{page--;draw();}).disabled=page===0;
                const position=node('span',`${page+1} / ${paged.pages} · ${images.length} 张`);position.setAttribute('aria-live','polite');pager.append(position);
                action(pager,'下一页',()=>{page++;draw();}).disabled=page+1===paged.pages;fragment.append(pager);list.replaceChildren(fragment);body.scrollTop=top;requestAnimationFrame(()=>{if(revision===drawRevision&&list.isConnected)body.scrollTop=top;});
            };
            const refresh=async(repair=false)=>{
                const epoch=++folderEpoch;list.setAttribute('aria-busy','true');selected.clear();selectedImages.clear();updateSelection();
                try{
                    const nextImages=await listImages();if(epoch!==folderEpoch)return false;
                    const failed=repair?await buildThumbnails(nextImages):0;
                    if(epoch!==folderEpoch)return false;
                    allImages=nextImages.sort(compareImagesNewest);while(selection.length&&!browseArchive(allImages,selection).items.length)selection.pop();paintFolders();draw();list.removeAttribute('aria-busy');if(failed)onError(Error(`${failed} 张缩略图补建失败，可刷新重试`));return true;
                }catch(error){if(epoch!==folderEpoch)return false;list.removeAttribute('aria-busy');onError(error);return false;}
            };
            const multiButton=action(controls,'多选',()=>{multiSelect=true;draw();});
            action(controls,'刷新列表',()=>refresh());
            action(controls,'补建缩略图',()=>refresh(true));
            action(controls,'清理旧 JPG 缓存',()=>cleanLegacyCopies(images));
            const cleanDates=action(controls,'清理选中日期',async()=>{if(!selected.size)throw new Error('请先勾选需要清理的日期');if(await deleteImages(null,images.filter(i=>selected.has(i.day)).map(i=>i.url)))await refresh();});
            refresh();
        }
        const flushFeature=pageFlush,commitFeature=commitPage;pageFlush=async()=>{for(const draft of fieldsLifecycle)await draft.flush();await commitFeature();await flushFeature();await panelSession.flush();};
        syncAppearance();
        const restore=()=>{if(epoch!==renderEpoch)return;
            if(keep)for(const item of root.querySelectorAll('[data-scroll-key]')){const position=positions.get(item.dataset.scrollKey);if(position){item.scrollTop=position.top;item.scrollLeft=position.left;}}
            const gallery=root.querySelector('.ika-sample-gallery');if(gallery)gallery.scrollTop=galleryTop;
            if(keep&&scroller&&outerTop!==undefined)scroller.scrollTop=outerTop;
            if(profileFocus)[...root.querySelectorAll('[data-profile-focus]')].find(item=>item.dataset.profileFocus===profileFocus)?.focus({preventScroll:true});
        };restore();requestAnimationFrame(restore);
    }
    root.addEventListener('ika-prompt-external',()=>root.onPromptExternal?.());
    root.addEventListener('ika-key-changed',()=>root.onKeyChanged?.());
    root.addEventListener('ika-profile-previews',event=>{panelSession.mergePreviews(event.detail?.profileId);paintPreviews();});
    for(const name of ['open-section','profile-previews','prompt-external','key-changed','binding-save-state']){
        root.addEventListener('miao-'+name,event=>root.dispatchEvent(new CustomEvent('ika-'+name,{detail:event.detail})));
    }
    root.addEventListener('ika-open-section',async event=>{if(!await leaveBindings())return;const detail=typeof event.detail==='string'?{section:event.detail}:event.detail||{};if(['resources','bindings','preferences'].includes(detail.section)){activeTab=detail.section;render();root.closest('.popup-content')?.scrollTo({top:0});}});
    root.flush=async()=>{await root.closest('dialog')?.querySelector('.ika-prompt-editor')?.flush?.();await pageFlush();};root.hasPending=()=>panelSession.hasPending()||fieldsLifecycle.some(draft=>draft.hasPending())||!!bindingPage?.hasPending()||!!promptModules?.hasPending();root.hasFailure=()=>panelSession.hasFailure()||fieldsLifecycle.some(draft=>draft.hasFailure())||!!bindingPage?.hasFailure?.()||!!promptModules?.hasFailure();root.guardLeave=leaveBindings;root.dispose=()=>{for(const draft of fieldsLifecycle)draft.dispose();panelSession.dispose();pageDispose();bindingPage?.dispose();bindingPage=null;};
    render();void loadAppearance();return root;
}
