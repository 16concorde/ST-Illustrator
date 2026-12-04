import {uiNode as node} from './dom.js';
import {createMigrationView} from './migration-view.js';
import {accountUiTheme,uiThemes} from './theme-names.js';
import {createSettingsPanelSession} from './settings-panel-session.js';
import {setUIIcon,uiIcons,fontAwesomeElement} from './fontawesome-icons.js';
import {createPromptAutosave} from './prompt-autosave.js';
import {createCharacterBindingsView} from './character-bindings-view.js';
import {reconcileProfileSelection} from '../profiles/profile-selection.js';
import {bindButtonPress} from './button-press.js';
import {ensureProfileIds} from '../profiles/profile-previews.js';
import {renderGenerationTab} from './settings-generation-tab.js';
import {renderConfigTab} from './settings-config-tab.js';
import {renderVibesTab} from './settings-vibes-tab.js';
import {renderResourcesTab} from './settings-resources-tab.js';
import {renderImagesTab} from './settings-images-tab.js';

const promptPresetOptions=[['character','角色重心'],['cinematic','电影分镜']];
const SECTIONS=[
    ['generation','生成','sliders'],
    ['config','配置','layer-group'],
    ['vibes','Vibe','wand-magic-sparkles'],
    ['resources','提示词','book'],
    ['bindings','角色管理','users'],
    ['images','图库','images'],
    ['preferences','设置','gear'],
];
const SECTION_LABELS=Object.fromEntries(SECTIONS.map(([id,label])=>[id,label]));
const FIELD_RANGES={
    宽度:[64,2048,64],
    高度:[64,2048,64],
    步数:[1,50,1],
    Guidance:[0,10],
    'Guidance Rescale':[0,1],
    种子:[-1,4294967295,1],
    参考强度:[0,1],
};
const panelMemory=new WeakMap();

export async function readPanelManifest(){
    const response=await fetch(new URL('../../manifest.json',import.meta.url),{cache:'no-store'});
    if(!response.ok)throw Error('版本读取失败');
    return response.json();
}

export function createSettingsPanel({
    overviewSummaries,overviewLifetime,getManifest=readPanelManifest,initializeUiTheme,
    migrationPreview,confirmMigration,confirmAction=confirmMigration,characterBindings,
    settings:runtimeSettings,savePanelSettingsPatch,confirmDeleteProfiles,confirmCustomVibeOrigin,
    exportPromptFile,refreshProfilePreview,getPreviewState,initialTab,
    cleanLegacyCopies,theme,onTheme,onChange:changed,onError,saveKey,saveCustomConnection,
    readConnectionKey,reinstallRegex,readPromptParameters,savePromptParameters,savePromptConfig,
    reloadPromptConfig,listImages,deleteImages,saveCapture,queueStatus,openImage,downloadImages,
    bindImage,imageStorage,chooseFloatingIcon,checkUpdate,installUpdate,refreshPage,listVibes,
    getVibePreview,findVibeEncoding,getVibeSaveState,retryVibeSave,importVibeFiles,exportVibeFiles,
    encodeVibe,deleteVibe,renameVibe,directKeyStatus,closeSettings,
}){
    const memory=panelMemory.get(runtimeSettings)||{galleryTop:0};
    panelMemory.set(runtimeSettings,memory);
    memory.promptExpanded??=new Set();
    memory.vibeDraft??={};

    const root=node('section',undefined,'ika-settings');
    root.id='ika-settings';

    const panelSession=createSettingsPanelSession({
        settings:runtimeSettings,
        persist:savePanelSettingsPatch,
        onState:({error})=>{
            syncAppearance();
            const text=error?.message||'',failed=!!error;
            const status=root.querySelector('.ika-panel-save-status');
            if(status){
                status.textContent=text;
                status.hidden=!text;
                root.querySelector('.ika-panel-save-retry').hidden=!failed;
                const resolve=root.querySelector('.ika-panel-save-resolve');
                if(resolve)resolve.hidden=!panelSession.canResolveConflict();
            }
        },
    });
    const settings=panelSession.view;
    const save=()=>{ensureProfileIds(settings.profiles);return panelSession.request();};
    const persistSettings=async()=>{ensureProfileIds(settings.profiles);await panelSession.request();await panelSession.flush();};
    const onChange=(...args)=>{void panelSession.flush().then(()=>changed(...args)).catch(()=>{});};

    const state={
        activeTab:initialTab||(matchMedia('(max-width:680px)').matches?'overview':'generation'),
        promptTab:'positive',
        selectedVibeId:null,
        samplePromptDraft:memory.samplePromptDraft,
        sortingProfiles:false,
        batchExport:false,
        exportSelection:new Set(),
        vibeWorkspace:false,
        batchVibes:false,
        vibeTransferBusy:false,
        vibeSelection:new Set(),
        pendingOrderFocus:null,
    };

    let fieldsLifecycle=[],renderRequest=0,fieldId=0,renderEpoch=0;
    let migrationPage=null,bindingPage=null,promptModules=null;
    let pageFlush=async()=>{},pageDispose=()=>{},paintPreviews=()=>{};
    let updateData=null,updateBusy=false,updateError='',updated=false;
    let checkedUpdates=false,themeReady=!initializeUiTheme,themeError='',initializing=false;

    const safe=fn=>async()=>{try{await fn();}catch(e){onError(e);}};
    const leaveBindings=async()=>{try{await pageFlush();return !bindingPage||await bindingPage.guardLeave();}catch(error){onError(error);return false;}};

    const about=node('footer',undefined,'ika-about');
    about.setAttribute('aria-label','关于');
    const displayName=node('strong','鱿鱿绘','ika-about-name');
    const authorLabel=node('div',undefined,'ika-about-credits');
    const versionLabel=node('span','版本读取中…','ika-version');
    const updateBox=node('div',undefined,'ika-update-status');
    updateBox.setAttribute('aria-live','polite');
    about.append(node('h3','关于','ika-sr-only'),displayName,versionLabel,authorLabel,updateBox);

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
            try{
                updateData=await checkUpdate(true);
                if(updateData.needsReload||updateData.isUpToDate===false){
                    if(!updateData.needsReload)await installUpdate();
                    updated=true;paintUpdate();await refreshPage();
                }
            }catch(error){updateError=error.message;updated=false;}
            finally{updateBusy=false;paintUpdate();}
        });
    }

    async function checkLatest(force=false){
        updateBusy=true;paintUpdate();
        try{updateData=await checkUpdate(force);}
        catch(error){updateError=error.message;}
        finally{updateBusy=false;paintUpdate();}
    }

    async function readManifest(){
        try{
            const {version,display_name,author,homePage}=await getManifest();
            if(typeof display_name==='string'&&display_name.trim())displayName.textContent=display_name.trim();
            if(typeof author==='string'&&author.trim()){
                authorLabel.replaceChildren();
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
                    }else row.append(`「${title}」`);
                    row.append(' '+credit[2]);
                }
            }
            versionLabel.textContent=typeof version==='string'&&version.trim()?`v${version.trim()}`:'版本未知';
        }catch{versionLabel.textContent='版本未知';}
    }

    function action(parent,label,fn,options=false){
        const config=typeof options==='object'&&options!==null?options:{primary:Boolean(options)};
        const primary=Boolean(config.primary);
        const shouldFlush=config.flush!==undefined?config.flush:!/^(重试|保留当前草稿|读取最新|继续|取消|放弃|清除 Key)/.test(label);
        const usePress=config.press!==undefined?config.press:/^(删除|清理)/.test(label);
        const b=node('button',label,`ika-button${primary?' ika-primary':''}`);
        b.type='button';
        const invoke=safe(async()=>{
            if(b.disabled)return;
            b.disabled=true;
            try{if(shouldFlush)await pageFlush();await fn();}
            finally{b.disabled=false;}
        });
        if(usePress)bindButtonPress(b,invoke);else b.onclick=invoke;
        parent.append(b);
        return b;
    }

    function field(parent,label,value,change,{type='text',options,wide=false,segmented=false,long=false}={}){
        if(segmented&&options){
            const wrap=node('div',undefined,`ika-field ika-field-segmented${wide?' ika-wide':''}`);
            const id='ika-field-'+(++fieldId);
            const heading=node('span',label);
            heading.id=id+'-label';
            const group=node('div',undefined,'ika-segmented');
            group.id=id;
            group.setAttribute('role','radiogroup');
            group.setAttribute('aria-label',label);
            group.setAttribute('aria-labelledby',heading.id);
            const status=node('small','','ika-field-error');
            status.id=id+'-error';
            status.setAttribute('role','status');
            group.setAttribute('aria-describedby',status.id);
            let currentValue=String(value??'');
            let groupDisabled=false;
            const buttons=[];
            const syncButtons=()=>{
                for(const button of buttons){
                    const selected=button.dataset.value===currentValue;
                    button.setAttribute('aria-checked',String(selected));
                    button.dataset.selected=String(selected);
                    button.tabIndex=selected?0:-1;
                    button.disabled=groupDisabled;
                }
            };
            Object.defineProperties(group,{
                value:{
                    get:()=>currentValue,
                    set:next=>{currentValue=String(next??'');syncButtons();},
                },
                disabled:{
                    get:()=>groupDisabled,
                    set:next=>{groupDisabled=Boolean(next);syncButtons();},
                },
            });
            const report=error=>{status.textContent=error.message;group.setAttribute('aria-invalid','true');};
            const apply=async()=>{
                await change(currentValue);
                status.textContent='';
                group.removeAttribute('aria-invalid');
            };
            let trigger;
            if(state.activeTab==='resources'){
                trigger=()=>{void Promise.resolve().then(apply).catch(report);};
            }else{
                const draft=createPromptAutosave({run:apply,onError:report});
                fieldsLifecycle.push(draft);
                trigger=()=>{draft.schedule();void draft.flush().catch(report);};
            }
            const selectValue=(nextValue,focus=false)=>{
                if(groupDisabled||nextValue===currentValue)return;
                currentValue=nextValue;
                syncButtons();
                if(focus)buttons.find(b=>b.dataset.value===currentValue)?.focus();
                trigger();
            };
            for(const [optValue,text] of options){
                const button=node('button',text,'ika-segment');
                button.type='button';
                button.setAttribute('role','radio');
                button.dataset.value=String(optValue);
                button.onclick=()=>selectValue(String(optValue));
                button.addEventListener('keydown',event=>{
                    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
                    event.preventDefault();
                    const index=buttons.indexOf(button);
                    const delta=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
                    const target=buttons[(index+delta+buttons.length)%buttons.length];
                    selectValue(target.dataset.value,true);
                });
                buttons.push(button);
                group.append(button);
            }
            syncButtons();
            const controls=node('span',undefined,'ika-field-controls ika-field-controls-segmented');
            controls.append(group,status);
            wrap.append(heading,controls);
            parent.append(wrap);
            return group;
        }
        const wrap=node('label',undefined,`ika-field${wide?' ika-wide':''}${long?' ika-field-long':''}`);
        wrap.append(node('span',label));
        const control=node(options?'select':type==='textarea'?'textarea':'input');
        if(!options&&type!=='textarea')control.type=type;
        if(options)for(const [optValue,text] of options){const o=node('option',text);o.value=optValue;control.append(o);}
        control.setAttribute('aria-label',label);
        control.id='ika-field-'+(++fieldId);
        wrap.htmlFor=control.id;
        control.value=value??'';
        if(type==='number'){control.step='any';control.inputMode='decimal';}
        const event=options?'change':'input';
        const status=node('small','','ika-field-error');
        status.id=control.id+'-error';
        status.setAttribute('role','status');
        control.setAttribute('aria-describedby',status.id);
        const report=error=>{status.textContent=error.message;control.setAttribute('aria-invalid','true');};
        const apply=async()=>{
            if(type==='number'&&(!control.value.trim()||!Number.isFinite(Number(control.value))||!control.checkValidity()))throw Error(label+'需填写有效数值');
            if(type==='number'&&FIELD_RANGES[label]){
                const [min,max,step]=FIELD_RANGES[label],num=Number(control.value);
                if(num<min||num>max||step&&num%step!==0)throw Error(label+'范围为 '+min+'～'+max+(step?'，步进 '+step:''));
            }
            await change(type==='number'?Number(control.value):control.value);
            status.textContent='';
            control.removeAttribute('aria-invalid');
        };
        if(state.activeTab==='resources'){
            control.addEventListener(event,()=>{void Promise.resolve().then(apply).catch(report);});
        }else{
            const draft=createPromptAutosave({run:apply,onError:report});
            fieldsLifecycle.push(draft);
            control.addEventListener(event,()=>{draft.schedule();if(options)void draft.flush().catch(report);});
            control.addEventListener('compositionstart',draft.compositionStart);
            control.addEventListener('compositionend',draft.compositionEnd);
        }
        const controls=node('span',undefined,'ika-field-controls');
        controls.append(control,status);
        wrap.append(controls);
        parent.append(wrap);
        return control;
    }

    function fieldHint(control,text){
        const hint=node('small',text,'ika-muted');
        hint.id='ika-field-hint-'+(++fieldId);
        const description=control.getAttribute('aria-describedby');
        control.setAttribute('aria-describedby',description?description+' '+hint.id:hint.id);
        const container=control.closest('.ika-field, label');
        const caption=container.firstElementChild;
        if(!control.hasAttribute('aria-label'))control.setAttribute('aria-label',caption.textContent);
        container.append(hint);
    }

    function section(parent,title){
        const box=node('section',undefined,'ika-section');
        box.append(node('h3',title));
        parent.append(box);
        return box;
    }

    function showPreparedFile(parent,result){
        parent.replaceChildren();
        parent.hidden=!result?.name;
        if(parent.hidden)return;
        const filename=field(parent,'文件名',result.name,()=>{});
        filename.readOnly=true;filename.onclick=()=>filename.select();
        const actions=node('div',undefined,'ika-actions');
        parent.append(actions);
        if(result.share)action(actions,'分享文件',result.share,{primary:true});
        action(actions,'保存文件',result.save);
        action(actions,'复制文件名',result.copy);
        parent.scrollIntoView({block:'nearest'});
    }

    function disposeSubFields(list){
        for(const draft of list){
            draft.dispose();
            const at=fieldsLifecycle.indexOf(draft);
            if(at>=0)fieldsLifecycle.splice(at,1);
        }
        list.length=0;
    }

    function render(){
        const request=++renderRequest;
        if(!root.children.length){paint();return;}
        void pageFlush().then(()=>{if(request===renderRequest)paint();}).catch(error=>{
            const status=root.querySelector('.ika-panel-save-status');
            if(status){status.hidden=false;status.textContent=error.message;}
        });
    }

    function renderOverviewTab(body,p){
        const overview=node('nav',undefined,'ika-overview');
        overview.setAttribute('aria-label','功能列表');
        body.append(overview);
        const statsController=new AbortController();
        pageDispose=()=>statsController.abort();
        const prompt=settings.promptConfig;
        const summaries={
            config:p.name,
            vibes:String(settings.vibeLibrary?.length||0),
            resources:prompt?.mode==='external'?'世界书':prompt?.mode==='builtin'
                ?promptPresetOptions.find(([value])=>value===(prompt.preset??'character'))?.[1]:undefined,
        };
        for(const [id,label,icon] of SECTIONS){
            const row=node('button',undefined,'ika-overview-row');
            row.type='button';row.dataset.destination=id;row.setAttribute('aria-label',label);
            const symbol=node('i',undefined,`fa-solid fa-${icon}`);
            symbol.setAttribute('aria-hidden','true');
            const copy=node('span',undefined,'ika-overview-copy');
            copy.append(node('strong',label));
            const badge=node('small');
            copy.append(badge);
            const showSummary=text=>{
                if(statsController.signal.aborted||badge.textContent===text)return;
                badge.textContent=text;badge.title=text;row.setAttribute('aria-description',text);
            };
            showSummary(overviewLifetime?.aborted?'—':summaries[id]||'—');
            overviewLifetime?.addEventListener('abort',()=>showSummary('—'),{once:true,signal:statsController.signal});
            overviewSummaries?.[id]?.watch(showSummary,statsController.signal);
            const arrow=node('span',undefined,'ika-overview-arrow');
            const chevron=node('i',undefined,'fa-solid fa-chevron-right');
            chevron.setAttribute('aria-hidden','true');
            arrow.append(chevron);
            row.append(symbol,copy,arrow);
            row.onclick=()=>{state.activeTab=id;render();root.closest('.popup-content')?.scrollTo({top:0});};
            overview.append(row);
        }
    }

    function renderPreferencesTab(body){
        const general=section(body,'总开关');
        const generalFields=node('div',undefined,'ika-general-fields');
        general.append(generalFields);
        const enabledControl=field(generalFields,'启用鱿鱿绘',settings.enabled!==false?'on':'off',value=>{
            settings.enabled=value==='on';
            save();
            onChange({enabledChanged:true});
        },{segmented:true,options:[['on','开启'],['off','关闭']]});
        fieldHint(enabledControl,'关闭后停止内置提示词注入与生图功能，已生成的楼层图片仍会保留。');

        const appearance=section(body,'外观');
        appearance.setAttribute('role','radiogroup');
        appearance.setAttribute('aria-label','外观');
        for(const [value,label] of Object.entries(uiThemes)){
            const row=node('label',undefined,'ika-theme-option'),radio=node('input');
            radio.type='radio';radio.name='ika-ui-theme';radio.value=value;row.dataset.sample=value;
            radio.onchange=()=>{
                if(!radio.checked||!themeReady)return;
                settings.uiTheme=value;syncAppearance();void panelSession.request();onChange();
            };
            const sample=node('span',undefined,'ika-theme-sample');
            sample.setAttribute('aria-hidden','true');
            row.append(radio,sample,node('span',label),node('small','✓ 当前'));
            appearance.append(row);
        }
        const status=node('p','','ika-theme-status');
        status.setAttribute('role','status');
        appearance.append(status);
        action(appearance,'重试外观初始化',loadAppearance,{flush:false}).classList.add('ika-theme-retry');

        const imageControls=section(body,'聊天图片');
        const controlFields=node('div',undefined,'ika-image-control-fields');
        imageControls.append(controlFields);
        field(controlFields,'图片操作布局',settings.imageControlsLayout==='overlay'?'overlay':'flat',value=>{
            settings.imageControlsLayout=value;save();onChange();
        },{segmented:true,options:[['flat','底部按钮'],['overlay','内嵌按钮']]});
        field(controlFields,'按钮显示模式',settings.imageControlsDisplay==='always'?'always':'interactive',value=>{
            settings.imageControlsDisplay=value;save();onChange();
        },{segmented:true,options:[['interactive','点击悬停'],['always','常驻显示']]});

        const migration=node('details',undefined,'ika-migration');
        migrationPage=createMigrationView({preview:migrationPreview,confirm:confirmAction,refreshSettings:panelSession.refresh});
        migration.append(node('summary','迁移画师串'),migrationPage.element);
        body.append(migration);
        pageFlush=migrationPage.settled;
        pageDispose=migrationPage.dispose;
        body.append(about);
        if(!checkedUpdates){checkedUpdates=true;void readManifest();void checkLatest();}
    }

    function paint(){
        for(const draft of fieldsLifecycle)draft.dispose();
        fieldsLifecycle=[];
        panelSession.refresh();
        pageDispose();
        root.onKeyChanged=null;
        root.onPromptExternal=null;
        migrationPage=null;
        promptModules=null;
        pageDispose=()=>{};
        pageFlush=async()=>{};
        bindingPage?.dispose();
        bindingPage=null;

        const profileFocus=root.contains(document.activeElement)?document.activeElement.closest?.('[data-profile-focus]')?.dataset.profileFocus:undefined;
        const previousGallery=root.querySelector('.ika-sample-gallery');
        if(previousGallery)memory.galleryTop=previousGallery.scrollTop;
        const previousImages=new Map();
        for(const tile of previousGallery?.querySelectorAll('[data-profile-focus]')||[]){
            const image=tile.querySelector('img[data-ika-original-url]:not([hidden])');
            if(image)previousImages.set(tile.dataset.profileFocus,image);
        }

        const galleryTop=memory.galleryTop;
        const epoch=++renderEpoch,keep=root.dataset.section===state.activeTab;
        const scroller=root.closest('.popup-content'),outerTop=scroller?.scrollTop;
        const positions=new Map([...root.querySelectorAll('[data-scroll-key]')].map(item=>[item.dataset.scrollKey,{top:item.scrollTop,left:item.scrollLeft}]));
        paintPreviews=()=>{};
        ensureProfileIds(settings.profiles);
        reconcileProfileSelection(settings);
        root.replaceChildren();
        root.dataset.theme=theme();
        root.dataset.section=state.activeTab;
        let commitPage=async()=>{};

        const header=node('header',undefined,'ika-header'),brand=node('div',undefined,'ika-brand');
        const back=node('button',undefined,'ika-drawer-back');
        back.type='button';setUIIcon(back,uiIcons.back);back.setAttribute('aria-label','返回功能列表');
        back.hidden=state.activeTab==='overview';
        back.onclick=async()=>{
            if(state.activeTab==='vibes'&&state.vibeWorkspace){
                if(!await leaveBindings())return;
                state.vibeWorkspace=false;render();return;
            }
            if((migrationPage?.element.parentElement.open&&migrationPage.back())||bindingPage?.back())return;
            if(!await leaveBindings())return;
            const previous=state.activeTab;
            state.activeTab='overview';
            render();
            requestAnimationFrame(()=>root.querySelector('.ika-overview-row[aria-label="'+SECTION_LABELS[previous]+'"]')?.focus());
            root.closest('.popup-content')?.scrollTo({top:0});
        };
        header.append(back);

        if(state.activeTab==='overview'){
            const title=node('h2');title.setAttribute('aria-label','鱿鱿绘');
            const plain=node('span','鱿鱿绘','ika-brand-plain');
            const svgNS='http://www.w3.org/2000/svg';
            const svgEl=(tag,attrs,text)=>{
                const element=document.createElementNS(svgNS,tag);
                for(const [k,v] of Object.entries(attrs||{}))element.setAttribute(k,String(v));
                if(text!==undefined)element.textContent=text;
                return element;
            };
            const svg=svgEl('svg',{class:'ika-brand-svg',viewBox:'0 -4 226 110','aria-hidden':'true',focusable:'false'});
            const group=svgEl('g',{transform:'rotate(-4 113 52)'});
            const shadowTL=svgEl('g',{class:'ika-title-shadow ika-title-shadow-tl',transform:'translate(-3, -6)'});
            const shadowBR=svgEl('g',{class:'ika-title-shadow ika-title-shadow-br',transform:'translate(6, 7)'});
            for(const [ch,x,y] of [['鱿',4,74],['鱿',66,71],['绘',130,68]]){
                shadowTL.append(svgEl('text',{x,y},ch));
                shadowBR.append(svgEl('text',{x,y},ch));
            }
            group.append(shadowTL,shadowBR);
            group.append(
                svgEl('text',{class:'ika-title-char',x:4,y:74},'鱿'),
                svgEl('text',{class:'ika-title-char',x:66,y:71},'鱿'),
                svgEl('text',{class:'ika-title-char ika-title-accent',x:130,y:68},'绘'),
                svgEl('text',{class:'ika-title-kana ika-title-kana-super',x:10,y:87,transform:'rotate(-2 40 84)',lang:'ja'},'スーパー'),
                svgEl('text',{class:'ika-title-kana ika-title-kana-paint',x:126,y:14,transform:'rotate(1.5 176 12)',lang:'ja'},'イカペイント'),
            );
            svg.append(group);
            title.append(plain,svg);
            brand.append(title);
            header.append(brand);
        }
        header.dataset.compact=String(state.activeTab!=='overview');
        const close=node('button',undefined,'ika-drawer-close');
        close.type='button';setUIIcon(close,uiIcons.close);close.setAttribute('aria-label','关闭设置');
        close.onclick=safe(()=>closeSettings());
        header.append(close);
        root.append(header);

        const tabs=node('nav',undefined,'ika-tabs');
        tabs.setAttribute('aria-label','设置分区');
        for(const [id,label] of SECTIONS){
            const b=node('button',label);
            b.type='button';b.dataset.active=String(state.activeTab===id);b.setAttribute('aria-pressed',String(state.activeTab===id));
            b.onclick=async()=>{if(!await leaveBindings())return;state.activeTab=id;render();root.closest('.popup-content')?.scrollTo({top:0});};
            tabs.append(b);
        }
        root.append(tabs);

        const body=node('div',undefined,'ika-panel-body');
        body.dataset.scrollKey='panel-'+state.activeTab;
        root.append(body);

        const saveStatus=node('p','','ika-panel-save-status ika-muted');
        saveStatus.setAttribute('role','status');saveStatus.hidden=true;
        body.append(saveStatus);
        const retry=action(body,'重试设置保存',()=>panelSession.retry(),{flush:false});
        retry.classList.add('ika-panel-save-retry');retry.hidden=true;
        const resolve=action(body,'保留当前草稿并覆盖冲突字段',async()=>{await panelSession.resolveConflict();},{flush:false});
        resolve.classList.add('ika-panel-save-resolve');resolve.hidden=!panelSession.canResolveConflict();

        const p=settings.profiles[settings.active];
        const shared={
            body,root,settings,memory,panelSession,state,
            section,field,fieldHint,action,safe,showPreparedFile,
            save,persistSettings,onChange,render,onError,confirmAction,
            fieldsLifecycle,disposeSubFields,
            epoch,getRenderEpoch:()=>renderEpoch,
            getPageFlush:()=>pageFlush,setPageFlush:fn=>{pageFlush=fn;},
            getPageDispose:()=>pageDispose,setPageDispose:fn=>{pageDispose=fn;},
            setCommitPage:fn=>{commitPage=fn;},
        };

        if(state.activeTab==='overview')renderOverviewTab(body,p);
        else if(state.activeTab==='preferences')renderPreferencesTab(body);
        else if(state.activeTab==='bindings'){
            bindingPage=createCharacterBindingsView({session:characterBindings,settings,onError,confirmAction});
            body.append(bindingPage);
        }else if(state.activeTab==='generation'){
            renderGenerationTab({...shared,chooseFloatingIcon,readConnectionKey,directKeyStatus,saveKey,saveCustomConnection,confirmCustomVibeOrigin,queueStatus});
        }else if(state.activeTab==='config'){
            renderConfigTab({...shared,p,previousImages,setPaintPreviews:fn=>{paintPreviews=fn;},confirmDeleteProfiles,exportPromptFile,refreshProfilePreview,getPreviewState,openImage,bindImage,listVibes});
        }else if(state.activeTab==='vibes'){
            renderVibesTab({...shared,directKeyStatus,findVibeEncoding,encodeVibe,retryVibeSave,getVibeSaveState,listVibes,getVibePreview,importVibeFiles,exportVibeFiles,renameVibe,deleteVibe});
        }else if(state.activeTab==='resources'){
            renderResourcesTab({...shared,promptPresetOptions,savePromptConfig,reloadPromptConfig,reinstallRegex,readPromptParameters,savePromptParameters,saveCapture,setPromptModules:m=>{promptModules=m;}});
        }else if(state.activeTab==='images'){
            renderImagesTab({...shared,imageStorage,listImages,deleteImages,openImage,downloadImages,bindImage,cleanLegacyCopies});
        }

        const flushFeature=pageFlush,commitFeature=commitPage;
        pageFlush=async()=>{for(const draft of fieldsLifecycle)await draft.flush();await commitFeature();await flushFeature();await panelSession.flush();};
        syncAppearance();

        const restore=()=>{
            if(epoch!==renderEpoch)return;
            if(keep)for(const item of root.querySelectorAll('[data-scroll-key]')){
                const position=positions.get(item.dataset.scrollKey);
                if(position){item.scrollTop=position.top;item.scrollLeft=position.left;}
            }
            const gallery=root.querySelector('.ika-sample-gallery');
            if(gallery)gallery.scrollTop=galleryTop;
            if(keep&&scroller&&outerTop!==undefined)scroller.scrollTop=outerTop;
            if(state.pendingOrderFocus){
                const {id,offset}=state.pendingOrderFocus;
                const next=[...root.querySelectorAll('.ika-order-row')].find(item=>item.dataset.profileId===id);
                (next?.querySelector(`[data-direction="${offset}"]:not(:disabled)`)||next?.querySelector('button:not(:disabled)'))?.focus({preventScroll:true});
            }else if(profileFocus){
                const target=[...root.querySelectorAll('[data-profile-focus]')].find(item=>item.dataset.profileFocus===profileFocus);
                (target?.querySelector('[aria-checked=true]')||target)?.focus({preventScroll:true});
            }
        };
        restore();
        requestAnimationFrame(()=>{restore();state.pendingOrderFocus=null;});
    }

    root.addEventListener('ika-prompt-external',()=>root.onPromptExternal?.());
    root.addEventListener('ika-key-changed',()=>root.onKeyChanged?.());
    root.addEventListener('ika-profile-previews',event=>{panelSession.mergePreviews(event.detail?.profileId);paintPreviews();});
    for(const name of ['open-section','profile-previews','prompt-external','key-changed','binding-save-state']){
        root.addEventListener('miao-'+name,event=>root.dispatchEvent(new CustomEvent('ika-'+name,{detail:event.detail})));
    }
    root.addEventListener('ika-open-section',event=>{
        void safe(async()=>{
            if(!await leaveBindings())return;
            const detail=typeof event.detail==='string'?{section:event.detail}:event.detail||{};
            if(['resources','bindings','preferences'].includes(detail.section)){
                state.activeTab=detail.section;
                render();
                root.closest('.popup-content')?.scrollTo({top:0});
            }
        })();
    });

    root.flush=async()=>{await root.closest('dialog')?.querySelector('.ika-prompt-editor')?.flush?.();await pageFlush();};
    root.hasPending=()=>panelSession.hasPending()||fieldsLifecycle.some(draft=>draft.hasPending())||!!bindingPage?.hasPending()||!!promptModules?.hasPending();
    root.hasFailure=()=>panelSession.hasFailure()||fieldsLifecycle.some(draft=>draft.hasFailure())||!!bindingPage?.hasFailure?.()||!!promptModules?.hasFailure();
    root.guardLeave=leaveBindings;
    root.dispose=()=>{
        ++renderRequest;
        for(const draft of fieldsLifecycle)draft.dispose();
        panelSession.dispose();
        pageDispose();
        bindingPage?.dispose();
        bindingPage=null;
    };

    render();
    void loadAppearance();
    return root;
}
