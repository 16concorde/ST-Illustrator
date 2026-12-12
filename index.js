import {uiNode as el} from './src/ui/dom.js';
import {compareMigration,commitMigration} from './src/profiles/profile-migration.js';
import {readMigrationSource} from './src/profiles/migration-sources.js';
import {roleFolderRequest,chooseRoleFolder,isRoleFolder} from './src/images/role-folders.js';
import {createOverviewSummary} from './src/ui/overview-summary.js';
import {galleryInventory} from './src/images/gallery-inventory.js';
import {imageMessageId,snapshotField,captureField,snapshotFields,captureFields} from './src/chat/message-fields.js';
import {accountUiTheme,setThemeSize} from './src/ui/theme-names.js';
import {imageBlockIdentity,aiLayoutEnabled} from './src/prompts/image-layout.js';
import {panelSettingsPatch} from './src/platform/panel-settings-patches.js';
import {bindSettingsShell} from './src/ui/settings-shell.js';
import * as bindingHostScript from '../../../../script.js';
import {createCharacterBindingHost} from './src/platform/character-binding-host.js';
import {createCharacterBindingsManagement} from './src/profiles/character-bindings-management.js';
import {createBindingChatSettings,readBindingChatObjects} from './src/chat/character-binding-chat-settings.js';
import * as hostPersonas from '../../../personas.js';
import {createCharacterBindingStorage} from './src/platform/character-bindings-storage.js';
import {createCharacterBindingsSession,snapshotSlot} from './src/profiles/character-bindings-session.js';
import {bindingReferences} from './src/prompts/character-binding-prompt.js';
import {initialPromptConfig,promptParameters,updatePromptParameters} from './src/prompts/prompt-settings.js';
import {savePromptCandidate,promptConfigError} from './src/prompts/prompt-config-save.js';
import {validateCaptureProtocol} from './src/prompts/prompt-runtime-renderer.js';
import {intendedConfigPatch,applyConfigPatch,mergePromptChanges} from './src/prompts/prompt-patches.js';
import {migrateTreeSettings,effectiveEnabled,promptConfigForComparison} from './src/prompts/tree-settings.js';
import {createPromptInjection,bindPromptInjection} from './src/platform/prompt-injection.js';
import {selectGenerationProfile,reconcileProfileSelection} from './src/profiles/profile-selection.js';
import {parseGenerationBody,generationCandidates} from './src/profiles/easter-egg-selection.js';
import {prepareGeneration,sendPrepared} from './src/generation/generation-lifecycle.js';
import {captureGenerationTag,resolveGenerationTag} from './src/generation/generation-target.js';
import {createPendingWritebackStore,currentChatKey,isValidChatId,matchPendingTarget} from './src/generation/pending-writeback.js';
import {generationTimeoutSeconds} from './src/generation/generation-timeout.js';
import {fingerprintKey,runWithQueue,validateQueueURL} from './src/queue/cloud-queue.js';
import {randomId} from './src/platform/browser-crypto.js';
import {localImagePath} from './src/images/image-thumbnails.js';
import {generationOptions,migrateGenerationOptions,migrateGenerationMode,runGenerationTask} from './src/generation/generation-options.js';
import {waitForGeneration} from './src/generation/generation-delay.js';
import {showPagePopup} from './src/ui/page-popup.js';
import {showPanelPage} from './src/ui/panel-page.js';
import {showFloatingIconPicker} from './src/ui/icon-picker.js';
import {defaultFontAwesomeIcon,fontAwesomeElement,validFontAwesomeIcon,setUIIcon,uiIcons} from './src/ui/fontawesome-icons.js';
import {createNotifications,createErrorNotifier} from './src/ui/notifications.js';
import {createQueueTransport} from './src/queue/queue-network.js';
import {hostFetch} from './src/platform/host-fetch.js';
import {bindButtonPress} from './src/ui/button-press.js';
import {checkedFetch,inStage,errorTitle,redactErrorText} from './src/platform/request-errors.js';
import {downloadImageSelection} from './src/images/downloads.js';
import {createImageStorage,browserRef,canonicalImageRef} from './src/images/image-storage.js';
import {createFolderStorage} from './src/images/image-storage-folder.js';
import {createBrowserStorage} from './src/images/image-storage-browser.js';
import {createImagePresentation} from './src/images/image-presentation.js';
import {showImageBatchExport} from './src/ui/image-batch-export.js';
import {createConfirmController} from './src/ui/confirm-dialog.js';
import {createImageViewer} from './src/ui/image-viewer.js';
import {createPromptViewer} from './src/ui/prompt-viewer.js';
import {readHostExtensionSettings,createPendingSettingsView} from './src/platform/host-settings.js';
import {promptFileData,promptBundleData,promptFilename,PROMPT_FILE_LIMIT,PROMPT_BUNDLE_LIMIT} from './src/prompts/prompt-files.js';
import {editedTag} from './src/prompts/tag-edit.js';
import { getContext, extension_settings } from '../../../extensions.js';
import * as extensionAPI from '../../../extensions.js';
import { saveBase64AsFile } from '../../../utils.js';
import * as hostUtils from '../../../utils.js';
import {bindImageGesture,createFloatingEntry} from './src/ui/interactions.js';
import {createSettingsSaveCoordinator,verifyPersistedSettings,SaveCancelledError,jsonEqual} from './src/platform/settings-save.js';
import {waitForHostSettingsReady} from './src/platform/settings-ready.js';
import {createPromptTranslator} from './src/prompts/translation.js';
import {installBundledRegex} from './src/resources/resources.js';
import * as hostSecrets from '../../../secrets.js';
import { getCurrentUserHandle } from '../../../user.js';
import * as popupAPI from '../../../popup.js';
import { callGenericPopup, POPUP_TYPE } from '../../../popup.js';
import { getScriptsByType, saveScriptsByType, SCRIPT_TYPES } from '../../regex/engine.js';
import { createSettingsPanel, readPanelManifest } from './src/ui/ui.js';
import {createDirectClient} from './src/novelai/direct-client.js';
import {createKeyVault,createAccountKeyVault,IKA_SECRET_LABEL,findDuplicateSecretIds} from './src/novelai/direct-key.js';
import {migrateConnection,connectionSnapshot,assertConnection,usesDirectGeneration,saveCustomConnection} from './src/novelai/nai-connection.js';
import {unzipNAIPNG} from './src/novelai/nai-response.js';
import {appendImageVersion,imageVersions,selectImageVersion,markImageVersionsDeleted} from './src/images/image-history.js';
import {selectVibes,profileVibeEnabled} from './src/vibe/vibe.js';
import {readVibeFiles,createVibePackage} from './src/vibe/vibe-files.js';
import {createExtensionUpdater} from './src/platform/updates.js';
import {archiveContext,validateArchivePath,imageArchiveLocation,rememberImage} from './src/images/image-archives.js';
import {createProfilePreviews,ensureProfileIds,resolveSamplePrompt} from './src/profiles/profile-previews.js';

import {readSwipeImage,writeSwipeImage,moveSwipeImage,swipeImageRecords,removeSwipeImages} from './src/chat/swipe-history.js';
import { defaults, parseBodyBlocks, maskReasoning, renderedBlockRange, stripMarkdownFormatting, buildRequest, latestImageMessage, canAutoGenerate, normalizeProfile, delimiterPattern } from './src/core/core.js';

const bootController=new AbortController();
const bootKey=Symbol.for('meow.settings.bootstrap');
// Both distributions can be installed on the same host. Coordinate hot reloads
// of this installation without aborting another extension's controller.
const installations=window[Symbol.for('ika.installations')]??=new Map();
const installPath=new URL('.',import.meta.url).pathname;
const previous=installations.get(installPath);
previous?.[bootKey].abort();
installations.set(installPath,{[bootKey]:bootController});
window.addEventListener('pagehide',()=>bootController.abort(),{once:true});
async function bootstrap(){
await (window.__TAURITAVERN__?.ready??window.__TAURITAVERN_MAIN_READY__);
const isTT=()=>Boolean(window.__TAURITAVERN__);
const ID='ika';
await waitForHostSettingsReady({isReady:()=>bindingHostScript.settingsReady,source:getContext().eventSource,event:getContext().eventTypes.SETTINGS_LOADED,signal:bootController.signal});
const accountScope=getCurrentUserHandle();
const base=new URL('.',import.meta.url);
const ctx=()=>getContext();
const requestQueue=createQueueTransport({getHeaders:()=>ctx().getRequestHeaders(),allowRelay:()=>!isTT()});
const fetchHostSettings=()=>hostFetch('/api/settings/get',{method:'POST',headers:ctx().getRequestHeaders(),body:'{}',cache:'no-store'});
if(!Object.hasOwn(extension_settings,ID)){
    const remote=await readHostExtensionSettings({
        fetchSettings:fetchHostSettings,
        isCurrent:()=>!bootController.signal.aborted&&getCurrentUserHandle()===accountScope,
        readError:'无法核实当前账户的设置，请重新加载',
        formatError:'宿主设置格式异常，已停止初始化',
    });
    if(Object.hasOwn(remote,ID))extension_settings[ID]??=remote[ID];
}
const newInstallation=!Object.hasOwn(extension_settings,ID);
if(!newInstallation&&!Array.isArray(extension_settings[ID]?.profiles))throw Error('ika 设置损坏，请从备份核对后重试');
const settings=extension_settings[ID] ??= {enabled:true,stream:false,pattern:'image###([\\s\\S]*?)###',profiles:[{...defaults}],active:0,installed:false};
const notices=createNotifications(settings,toastr,{prepare:()=>{popupAPI.fixToastrForDialogs?.();const container=document.getElementById('toast-container');if(container)container.inert=false;}});
const generationModeMigrated=migrateGenerationMode(settings);
settings.theme = 'auto';
settings.imageArchive??={};
delete settings.archiveMode;
delete settings.libraryView;
const samplePrompt=resolveSamplePrompt(settings.samplePrompt);
const samplePromptMigrated=settings.samplePrompt!==samplePrompt;
settings.samplePrompt=samplePrompt;
settings.profiles=settings.profiles.map(normalizeProfile);
const generationOptionsMigrated=migrateGenerationOptions(settings,{newInstallation});
const connectionMigrated=migrateConnection(settings,{newInstallation});
settings.floatingReroll ??= false;
settings.floatingIconType=settings.floatingIconType==='fontawesome'?'fontawesome':'default';
const unusedPawDefault=settings.floatingIconType==='default' && settings.floatingIcon?.name==='fa-paw' && settings.floatingIcon?.unicode==='f1b0';
if(unusedPawDefault || !validFontAwesomeIcon(settings.floatingIcon))settings.floatingIcon={...defaultFontAwesomeIcon};
const migratedImageFormat=settings.exportFormat!==undefined;
settings.storageFormat=(settings.storageFormat??settings.exportFormat)==='jpg'?'jpg':'png';
delete settings.exportFormat;
settings.queueUrl ||= 'https://miao-image-queue.savlu329.workers.dev';
settings.keyHash ??= '';
settings.customSecretId ??= '';
if(settings.startTag===undefined){
    const legacy=(settings.pattern||'').match(/^(.*?)\(\[\\s\\S\]\*\?\)(.*?)$/);
    settings.startTag=legacy?legacy[1].replace(/\\(.)/g,'$1'):'image###';
    settings.endTag=legacy?legacy[2].replace(/\\(.)/g,'$1'):'###';
}
settings.endTag ??= '###';
// The visible delimiters are authoritative, including for legacy saved patterns.
settings.pattern = delimiterPattern(settings.startTag,settings.endTag);
const running=new Set();
const attempted=new Set();
const cardBindings=new WeakMap();
const pendingWritebacks=createPendingWritebackStore({account:accountScope});
let pendingWritebackTail=Promise.resolve();
const gen={
    streamActive:false,
    protocolLocked:false,
    chat:null,
    bindingCapture:null,
    autoSession:null,
    autoScheduled:false,
    renderTimer:null,
    streamTimer:null,
    clearTimers(){clearTimeout(this.renderTimer);this.renderTimer=null;clearTimeout(this.streamTimer);this.streamTimer=null;},
    clearStreamTimer(){clearTimeout(this.streamTimer);this.streamTimer=null;},
    endStream(){this.clearStreamTimer();const same=this.chat===currentChat();this.streamActive=false;this.chat=null;return same;},
    resetChat(){this.clearStreamTimer();this.streamActive=false;this.protocolLocked=false;this.chat=null;this.autoSession=null;this.bindingCapture=null;},
    isStreamingCurrent(){return this.streamActive&&this.chat===currentChat();},
};
let chatObserver,chatRootObserver,observedChat,imageSaves=0;
let queue=Promise.resolve(),settingsHost=null,imageToolsEpoch=0,writingSecret=0,secretQueue=Promise.resolve();
let settingsPopup=null,floatingDispose=()=>{},lastGestureReroll=0;
const bindingHost=createCharacterBindingHost({context:ctx,persona:()=>hostPersonas.user_avatar,account:getCurrentUserHandle,writeExtensionField:extensionAPI.writeExtensionField,busy:()=>!!gen.chat||imageSaves>0||bindingHostScript.isChatSaving===true||bindingHostScript.isGenerating?.()===true});
const characterBindingStorage=createCharacterBindingStorage({getHeaders:()=>ctx().getRequestHeaders(),scope:bindingHost.scope});
const bindingManagement=createCharacterBindingsManagement({storage:characterBindingStorage,host:bindingHost});
const bindingChatSettings=createBindingChatSettings({host:bindingHost,management:bindingManagement});
const characterBindings=createCharacterBindingsSession({context:ctx,persona:()=>hostPersonas.user_avatar,storage:characterBindingStorage,management:bindingManagement,chatSettings:bindingChatSettings,mode:()=>settings.promptConfig,models:()=>{
    const selected=settings.profileSelectionMode==='random'?settings.profiles.filter(p=>settings.randomProfileIds?.includes(p.id)):[settings.profiles[settings.active]];
    if(settings.eggProfileEnabled)selected.push(settings.profiles.find(p=>p.id===settings.eggProfileId));
    return selected.filter(Boolean).map(p=>p.model);
}});
let promptConfigReady=false;
const generationProtocol=type=>{const message=latestImageMessage(ctx().chat);return type==='continue'&&message?messageProtocol(message):{start:settings.startTag,end:settings.endTag};};
async function flushPromptDrafts(type){
    await settingsHost?.flush?.();await promptSaveTail;
    if(promptConfigReady&&!jsonEqual(promptConfigForComparison(await readRemotePromptConfig()),promptConfigForComparison(settings.promptConfig))){promptExternalStale=true;settingsHost?.dispatchEvent(new Event('ika-prompt-external'));}
    if(promptExternalStale)throw Error('提示词已在其他页面更改，请在提示词页读取最新配置');
    if(gen.autoSession){gen.autoSession.capture=generationProtocol(type);gen.autoSession.eggEnabled=settings.eggProfileEnabled&&(settings.promptConfig?.mode!=='builtin'||effectiveEnabled(settings.promptConfig,'egg'));gen.autoSession.marker=gen.autoSession.eggEnabled ? settings.promptConfig?.params?.eggMarker : '';}
    gen.protocolLocked=true;
}
const promptInjection=createPromptInjection({context:ctx,settings,isReady:()=>promptConfigReady,imageLayout:()=>aiLayoutEnabled(settings),bindings:characterBindings,flush:flushPromptDrafts,captureProtocol:generationProtocol,onRetry:()=>errorPopup.recover({source:'prompt-injection'}),onRecovered:stage=>errorPopup.recover({source:'prompt-injection',stage}),onError:error=>errorPopup(error,{category:'提示词',source:'prompt-injection'})});
let promptStarted=false,promptRevision=0,pendingPrompt=null,pendingPanel=null,settingsWriteTail=Promise.resolve(),promptSaveTail=Promise.resolve(),promptExternalStale=false;
const pendingView=createPendingSettingsView(settings,{
    getPendingPanel:()=>pendingPanel,
    getPendingPrompt:()=>pendingPrompt,
    delimiterPattern,
});
const ownsSettings=()=>!bootController.signal.aborted&&getCurrentUserHandle()===accountScope&&[settings,pendingView].includes(extension_settings[ID]);
const syncSettingsView=()=>{if(!ownsSettings())throw new SaveCancelledError();extension_settings[ID]=pendingPrompt||pendingPanel?pendingView:settings;};
const refreshPrompt=()=>{if(!promptStarted)return;try{promptInjection.update();}catch{}};
const save=()=>{syncSettingsView();if(settings.promptConfig?.version===2)refreshPrompt();return ctx().saveSettingsDebounced();};
const enqueue=run=>{const job=queue.then(run);queue=job.catch(()=>{});return job;};
const saveCoordinator=createSettingsSaveCoordinator({saveNow:()=>bindingHostScript.saveSettings(),source:ctx().eventSource,event:ctx().eventTypes.SETTINGS_UPDATED,minVerifyIntervalMs:100,isCurrent:ownsSettings});
bootController.signal.addEventListener('abort',()=>saveCoordinator.dispose(),{once:true});
const verifyFields=(select,expected)=>()=>verifyPersistedSettings({id:ID,select,expected,fetchSettings:fetchHostSettings});
const persistSettings=({select=value=>value,key='settings'}={})=>{
    const expected=structuredClone(select({...settings,...pendingPanel,...(pendingPrompt?{promptConfig:pendingPrompt}:{})}));
    return saveCoordinator.submit({key,prepare:syncSettingsView,verifyPersisted:verifyFields(select,expected)});
};
// Preview results belong to the generator, including while a panel transaction is
// pending. Never verify or persist the panel's older preview snapshot instead.
const persistProfilePreview=({profileId})=>{
    const select=s=>s.profiles.find(p=>p.id===profileId)?.preview;
    const expected=structuredClone(select(settings));
    if(!expected)return Promise.reject(Error('例图所属配置已移除'));
    return saveCoordinator.submit({key:'profile-preview:'+profileId,prepare:()=>{
        if(!settings.profiles.some(p=>p.id===profileId))throw new SaveCancelledError();
        const pending=pendingPanel?.profiles?.find(p=>p.id===profileId);
        if(pending)pending.preview=structuredClone(expected);
        syncSettingsView();
    },verifyPersisted:verifyFields(select,expected)});
};

const folderStorage=createFolderStorage({fetchImage:hostFetch,saveImage:saveBase64AsFile,
    async saveThumbnail(image,ch_name,filename,format){
        const res=await hostFetch('/api/images/upload',{method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify({image,ch_name,filename,format})});
        if(!res.ok){
            const unsupported=res.status===400&&(await res.json().catch(()=>null))?.error==='Invalid image format';
            throw Object.assign(Error('缩略图上传失败 HTTP '+res.status),{status:unsupported?415:res.status});
        }
        const saved=await res.json();
        if(typeof saved.path!=='string')throw Error('宿主未返回缩略图路径');
        const stem='/user/images/'+ch_name+'/'+filename,path=localImagePath(saved.path);
        if(path!==stem+'.'+format){
            const converted=format==='webp'&&[stem+'.jpg',stem+'.png'].includes(path);
            throw Object.assign(Error('宿主返回的缩略图路径与上传格式不一致'),{status:converted?415:undefined});
        }
    },warn:m=>notices.warning(m),list:listFolderImages,
    post:(endpoint,body)=>hostFetch('/api/'+endpoint,{method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify(body)})});
const browserStorage=createBrowserStorage(accountScope);
const imageScope=bindingHost.scope();
const imageStorage=createImageStorage({folder:folderStorage,browser:browserStorage,userId:accountScope,activeUser:getCurrentUserHandle,scopeCurrent:()=>ownsSettings()&&bindingHost.scope()===imageScope,
    warn:m=>notices.warning(m)});
const imagePresentation=createImagePresentation(imageStorage);
const bindImage=imagePresentation.bind;
function storageSnapshot(){
    const context=ctx(),archive=archiveContext(context),role=roleFolderRequest(context,archive);
    return {location:imageStorage.location(),format:settings.storageFormat,folder:chooseRoleFolder(role,settings.imageFolderOwners??{}),archive,role};
}
async function prepareRoleStorage(storage){
    if(storage.location!=='folder')return;
    const role=storage.role;
    const reserve=async()=>{
        const remote=(await savedExtensions())[ID]?.imageFolderOwners??{};
        const known=Object.entries(remote).find(([folder,owner])=>isRoleFolder(folder)&&owner===role.owner);
        if(known){settings.imageFolderOwners=remote;return known[0];}
        const directories=await (await imageAPI('folders',{})).json();
        const folder=chooseRoleFolder(role,remote,directories);
        const owners={...remote,[folder]:role.owner};
        await persistPanelPatch([{path:['imageFolderOwners'],value:owners}],{imageFolderOwners:remote});
        return folder;
    };
    storage.folder=await enqueueSettingsWrite(reserve);
}
async function saveGeneratedImage(data,storage,name,record){
    const url=await inStage('image-save',()=>imageStorage.save(data,storage,name,record));
    invalidateGallery();
    if(rememberImage(settings.imageArchive,url,storage.archive,location.href))save();
    return url;
}
async function storedLocation(url){return browserRef(url)?await imageStorage.info(url):imageArchiveLocation(url,location.href);}

ensureProfileIds(settings.profiles);
for(const warning of reconcileProfileSelection(settings))notices.warning(warning,'配置选择');
const profilePreviews=createProfilePreviews({profiles:()=>settings.profiles,library:()=>settings.vibeLibrary,prompt:()=>settings.samplePrompt,onQueued:()=>notices.info('例图已加入生图队列','鱿鱿绘'),enqueue,generate:requestImage,saveImage:(data,scope,record)=>saveGeneratedImage(data,{...scope.storage,folder:"鱿鱿-例图"},`ika-sample-${Date.now()}-${randomId()}`,record),persist:persistProfilePreview,isCurrent:ownsSettings,onChange:detail=>{if(ownsSettings())settingsHost?.dispatchEvent(new CustomEvent('ika-profile-previews',{detail}));},onError:error=>generationError(error)});
const directUser=getCurrentUserHandle();
const customSecretSlot='ika_custom_novelai';
function assertKeyUser(){
    if(getCurrentUserHandle()!==directUser)throw Error('酒馆用户已切换，请刷新页面后重试');
}
function enqueueSecretWork(run){
    const job=secretQueue.catch(()=>{}).then(run);
    secretQueue=job;
    return job;
}
async function deleteHostSecret(slot,id){
    if(!slot||!id)return;
    const response=await hostFetch('/api/secrets/delete',{method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify({key:slot,id})});
    if(!response.ok)throw Error(`清理旧 Key 失败 HTTP ${response.status}`);
}
function connectionVault(slot,scope,hashField,{trackList=false,secretIdField=''}={}){
    return createAccountKeyVault({
        device:createKeyVault(scope),getHash:()=>settings[hashField],fingerprint:fingerprintKey,assertUser:assertKeyUser,
        getSecretId:secretIdField?()=>settings[secretIdField]||'':undefined,
        setSecretId:secretIdField?id=>{settings[secretIdField]=id||'';}:undefined,
        readHost:async()=>{
            if(!settings[hashField]&&!hostSecrets.secret_state?.[slot])return '';
            if(hostSecrets.canViewSecrets&&!await hostSecrets.canViewSecrets())return '';
            return await hostSecrets.findSecret?.(slot)||'';
        },
        listHost:()=>Array.isArray(hostSecrets.secret_state?.[slot])?hostSecrets.secret_state[slot]:(trackList?[]:undefined),
        deleteHost:id=>deleteHostSecret(slot,id),
        refreshHost:()=>hostSecrets.readSecretState?.(),
        writeHost:key=>hostSecrets.writeSecret(slot,key,IKA_SECRET_LABEL),
    });
}
const directVault=connectionVault(hostSecrets.SECRET_KEYS.NOVEL,directUser,'keyHash',{trackList:true});
const customVault=connectionVault(customSecretSlot,JSON.stringify([directUser,'custom-novelai']),'customKeyHash',{secretIdField:'customSecretId'});
async function cleanupDuplicateSecrets(){
    return enqueueSecretWork(async()=>{
        if(!ownsSettings())return;
        assertKeyUser();
        const slots=[hostSecrets.SECRET_KEYS.NOVEL,customSecretSlot];
        if(!slots.some(slot=>Array.isArray(hostSecrets.secret_state?.[slot]))&&typeof hostSecrets.readSecretState==='function'){
            await hostSecrets.readSecretState();
        }
        if(!ownsSettings())return;
        assertKeyUser();
        let exposePromise;
        const checkExpose=()=>{exposePromise??=Promise.resolve(hostSecrets.canViewSecrets?hostSecrets.canViewSecrets():false).then(Boolean).catch(()=>false);return exposePromise;};
        let removed=false;
        writingSecret++;
        try{
            for(const slot of slots){
                const entries=hostSecrets.secret_state?.[slot];
                if(!Array.isArray(entries))continue;
                const duplicateIds=await findDuplicateSecretIds(entries,{
                    label:IKA_SECRET_LABEL,
                    canExpose:checkExpose,
                    readSecretById:id=>hostSecrets.findSecret?.(slot,id),
                });
                for(const id of duplicateIds){
                    if(!ownsSettings())return;
                    assertKeyUser();
                    try{await deleteHostSecret(slot,id);removed=true;}catch{}
                }
            }
        }finally{writingSecret--;}
        if(removed&&ownsSettings())await hostSecrets.readSecretState?.();
    });
}
async function directKeyStatus(){
    const hash=connectionSnapshot(settings).keyHash;
    const custom=settings.naiConnection==='custom';
    const slot=custom?customSecretSlot:hostSecrets.SECRET_KEYS.NOVEL;
    const state=hostSecrets.secret_state?.[slot];
    const serverSaved=state===true||Boolean(state?.length);
    const key=hash||serverSaved?await (custom?customVault:directVault).get():'';
    return {ready:Boolean(hash&&key&&await fingerprintKey(key)===hash),serverSaved,keyLength:[...key].length};
}
const summaryScope=bindingHost.scope(),summaryLifetime=new AbortController();
bootController.signal.addEventListener('abort',()=>summaryLifetime.abort(),{once:true});
function summaryCurrent(){
    if(!ownsSettings() || bindingHost.scope()!==summaryScope)summaryLifetime.abort();
    return !summaryLifetime.signal.aborted;
}
const summaryPrefix=bindingHost.canPersistDrafts()?'ika-overview:v1:'+JSON.stringify([summaryScope,installPath])+':':null;
const summary=(id,minutes,valid,load)=>createOverviewSummary({
    key:summaryPrefix && summaryPrefix+id,current:summaryCurrent,
    ttl:minutes*60000,valid,load,lifetime:summaryLifetime.signal,
});
let fullGallery=null,galleryCache=null,galleryEpoch=0,versionSummary=null,manifestRequest;
const extensionName=decodeURIComponent(installPath.split('/').filter(Boolean).pop());
const loadedManifest=extensionAPI.getExtensionManifest?.(extensionName);
function getManifest(){
    if(loadedManifest)return Promise.resolve(loadedManifest);
    manifestRequest??=readPanelManifest().catch(error=>{manifestRequest=null;throw error;});
    return manifestRequest;
}
const versionText=result=>result.isUpToDate?'已是最新':'NEW!';
const updater=createExtensionUpdater({moduleURL:import.meta.url,getHeaders:()=>ctx().getRequestHeaders(),onChecked:data=>versionSummary?.capture()(versionText(data)),getGlobal:name=>extensionAPI.extensionTypes?.[name]==='global'});
function prepareVersionSummary(manifest){
    if(manifest?.version && !versionSummary){
        const identity=JSON.stringify([manifest.version,manifest.homePage||'',extensionAPI.extensionTypes?.['third-party/'+extensionName]||'local']);
        versionSummary=summary('preferences:'+identity,10,text=>['已是最新','NEW!'].includes(text),async()=>versionText(await updater.check()));
    }
    return versionSummary;
}
if(loadedManifest)prepareVersionSummary(loadedManifest);
else void getManifest().then(prepareVersionSummary).catch(()=>{});
const overviewSummaries={
    generation:summary('generation',5,text=>['已连接','未连接','已关闭'].includes(text),async()=>{
        if(!settings.enabled)return '已关闭';
        const status=await directKeyStatus();
        return status.ready||status.serverSaved?'已连接':'未连接';
    }),
    bindings:summary('bindings',10,text=>typeof text==='string' && /^\d+\/\d+$/.test(text),async signal=>{
        const {bound,total}=await bindingManagement.cardBindingCounts(signal);
        return bound+'/'+total;
    }),
    images:summary('images',15,text=>typeof text==='string' && /^\d+$/.test(text),async()=>{
        const {items,complete}=await readFullGallery();
        if(complete)return String(items.length);
    }),
    preferences:{watch(listener,signal){
        if(versionSummary)return versionSummary.watch(listener,signal);
        void getManifest().then(manifest=>{
            if(!manifest.version)throw Error('版本未知');
            prepareVersionSummary(manifest);
            versionSummary.watch(listener,signal);
        }).catch(()=>{
            if(!signal.aborted && summaryCurrent())void updater.check().then(result=>{
                if(!signal.aborted && summaryCurrent())listener(versionText(result));
            }).catch(()=>{});
        });
    }},
};
function invalidateGallery(){
    galleryEpoch++;
    fullGallery=null;
    galleryCache=null;
    overviewSummaries.images.invalidate();
}
const activeVault=()=>settings.naiConnection==='custom'?customVault:directVault;
const direct=createDirectClient({settings,save,persist:()=>persistSettings({key:'vibes',select:s=>s.vibeLibrary}),onDiagnostic:entry=>console.error('[ika NovelAI]',JSON.stringify(entry)),getHeaders:()=>ctx().getRequestHeaders(),getKey:async(expectedKeyHash,connection)=>{
    if(getCurrentUserHandle()!==directUser)throw Error('酒馆用户已切换，请刷新页面后重试');
    assertConnection(settings,connection);
    const key=await (connection.naiConnection==='custom'?customVault:directVault).get();
    const actualHash=key?await fingerprintKey(key):'';
    if(expectedKeyHash&&actualHash!==expectedKeyHash)throw Error('NovelAI Key 已更换，请重新生成');
    if(key&&(!connection.keyHash||actualHash!==connection.keyHash))throw Error('直连 Key 与当前配置不匹配，请在本插件重新保存当前 Key');
    return key;
},unzipPNG:unzipNAIPNG});

async function showPopup(content,type,input='',options={}){
    if(type===POPUP_TYPE.TEXT&&content?.matches?.('.ika-image-viewer')){
        const parent=settingsPopup?.dlg?.isConnected?settingsPopup.dlg:settingsHost?.closest('dialog');
        return parent?showPanelPage(content,{...options,parent}):openSettings(undefined,{content,options});
    }
    const uiTheme=content?.dataset?.ikaUiTheme||settingsHost?.dataset.ikaUiTheme||accountUiTheme(settings);
    if(isTT()&&type===POPUP_TYPE.TEXT&&content?.matches?.('.ika-settings,.ika-prompt-view'))return showPagePopup(content,{...options,uiTheme,parent:content.matches('.ika-settings')?undefined:settingsHost?.closest('dialog')});
    let dispose=()=>{};
    try{return await callGenericPopup(content,type,input,{...options,animation:'none',onOpen:popup=>{
        const dialog=popup.dlg;dialog.dataset.ikaUiTheme=uiTheme;dialog.classList.add('ika-modal');
        const viewport=window.visualViewport;
        const fit=()=>{setThemeSize(dialog,'vv-width',(viewport?.width||innerWidth)+'px');setThemeSize(dialog,'vv-height',(viewport?.height||innerHeight)+'px');setThemeSize(dialog,'vv-left',(viewport?.offsetLeft||0)+'px');setThemeSize(dialog,'vv-top',(viewport?.offsetTop||0)+'px');};
        fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);window.addEventListener('resize',fit);
        dispose=()=>{viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);window.removeEventListener('resize',fit);};
        options.onOpen?.(popup);
    }});}finally{dispose();}
}

const errorPopup=createErrorNotifier(notices);
const guard=fn=>(...args)=>Promise.resolve().then(()=>fn(...args)).catch(errorPopup);
const confirmController=createConfirmController({
    isTT,
    showPopup,
    confirmPopupType:POPUP_TYPE.CONFIRM,
    getSettingsHost:()=>settingsHost,
    getUiTheme:()=>accountUiTheme(settings),
});
const confirmSettings=confirmController.confirm;
const generationError=error=>errorPopup(error,{category:errorTitle(error,'生图失败'),source:'generation'});
function reasoningFormat(){const r=ctx().powerUserSettings?.reasoning||{};return {prefix:ctx().substituteParams?.(r.prefix||'')??r.prefix,suffix:ctx().substituteParams?.(r.suffix||'')??r.suffix};}
function messageProtocol(message,swipe=message.swipe_id??0){
    const stored=message.extra?.[captureField(message.extra,swipe)]?.[swipe];if(stored)return stored;
    const current={start:settings.startTag,end:settings.endTag},text=(message.swipe_id??0)===swipe?message.mes:message.swipes?.[swipe];
    const capture=gen.bindingCapture;
    const fresh=capture&&capture.chat===currentChat()&&(!capture.existing.has(message)||message===latestImageMessage(ctx().chat)&&capture.tail&&message.mes!==capture.tail.text);
    if(fresh||parseBodyBlocks(text,settings.pattern,reasoningFormat()).length)return current;
    // Bounded compatibility for unversioned history, never for a new generation frame.
    return {start:'image###',end:'###'};
}
function messagePattern(message,swipe=message.swipe_id??0){const p=messageProtocol(message,swipe);return delimiterPattern(p.start,p.end);}
function blocks(message) { return parseBodyBlocks(message.mes,messagePattern(message),reasoningFormat()); }
const blockSlot=block=>`body:${block.bodyIndex}:${imageBlockIdentity(block)}`;
function identity(message,block) { return `${message.swipe_id??0}:${blockSlot(block)}`; }
function state(message,key) {
    const at=key.indexOf(':'),swipe=Number(key.slice(0,at)),slot=key.slice(at+1),content=slot.replace(/^(?:body:)?\d+:/,'');
    const text=(message.swipe_id??0)===swipe?message.mes:message.swipes?.[swipe];
    const all=parseBodyBlocks(text,messagePattern(message,swipe),reasoningFormat()),block=all.find(b=>blockSlot(b)===slot),unique=all.filter(b=>promptIdentity(imageBlockIdentity(b))===promptIdentity(content)).length===1;
    return readSwipeImage(message,swipe,slot,unique,block&&!block.layout?`${block.index}:${block.prompt}`:undefined);
}

function currentChat() { return String(ctx().getCurrentChatId()); }
const promptIdentity=prompt=>String(prompt).replace(/\s+/g,' ').trim();
function liveMessage(message,id=imageMessageId(message)){
    const {chat}=ctx();
    if(chat.includes(message)&&imageMessageId(message)===id)return message;
    if(!id)return null;
    const matches=chat.filter(candidate=>imageMessageId(candidate)===id);
    return matches.length===1?matches[0]:null;
}
function activeChatKey() { return typeof currentChatKey==='function'?currentChatKey(ctx()):currentChat(); }
function taskTarget(task,inactive=false){
    const sameChat=currentChat()===task.chat&&(!task.chatKey||typeof currentChatKey!=='function'||activeChatKey()===task.chatKey);
    if(task.cancelled||!sameChat)return null;
    let message=liveMessage(task.message,task.messageId);
    if(!message&&task.leftChat&&typeof matchPendingTarget==='function'){
        const matched=matchPendingTarget(ctx().chat,task,{messagePattern,reasoningFormat});
        if(matched){
            message=matched.message;
            if(!imageMessageId(message)&&task.messageId)message.ika_image_id=task.messageId;
            task.message=message;
            task.leftChat=false;
        }
    }
    if(!message){task.cancelled=true;return null;}
    const active=(message.swipe_id??0)===task.swipe;if(!active&&!inactive)return null;
    const text=active?message.mes:message.swipes?.[task.swipe];
    if(typeof text!=='string'){task.cancelled=true;return null;}
    const pattern=messagePattern(message,task.swipe),format=reasoningFormat();
    let checked=task.checked;
    if(checked?.text!==text||checked.pattern!==pattern||checked.prefix!==format.prefix||checked.suffix!==format.suffix){
        const all=parseBodyBlocks(text,pattern,format);
        checked=task.checked={text,pattern,prefix:format.prefix,suffix:format.suffix,block:resolveGenerationTag(task.tag,text,all,format),last:all.at(-1)};
    }
    const {block}=checked;
    if(!block||(task.profileSource==='egg'&&block!==checked.last)){task.cancelled=true;return null;}
    return {message,block};
}
function taskFor(message,block){
    for(const task of running){
        if(task.message!==message&&task.messageId!==imageMessageId(message))continue;
        const target=taskTarget(task);
        if(target?.message===message&&target.block.bodyIndex===block.bodyIndex&&target.block.raw===block.raw)return task;
    }
}
function generate(message,block,{automatic=false,egg,source}={}) {
    if(!settings.enabled){
        if(!automatic)notices.info('鱿鱿绘已关闭，请在设置中开启后再生成','鱿鱿绘');
        return;
    }
    if(!automatic)errorPopup.recover({source:'generation'});
    const chat=currentChat(),chatKey=activeChatKey(),swipe=source?.swipe??message.swipe_id??0;
    const live=liveMessage(message);
    if(!live||(source&&source.chat!==chat)||(live.swipe_id??0)!==swipe){generationError(Error('聊天或分支已切换，请重新生成'));return;}
    const text=source?.text??message.mes,pattern=source?.pattern??messagePattern(message,swipe),format=source?.format??reasoningFormat();
    const tag=captureGenerationTag(text,parseBodyBlocks(text,pattern,format),block,format);
    if(!tag){generationError(Error('原 tag 已删除或修改，请重新生成'));return;}
    if(!imageMessageId(live))live.ika_image_id=randomId();
    const task={message:live,messageId:imageMessageId(live),messageIndex:ctx().chat.indexOf(live),sendDate:live.send_date??null,isUser:Boolean(live.is_user),name:typeof live.name==='string'?live.name:'',chat,chatKey,swipe,tag,storage:storageSnapshot(),status:'准备中',leftChat:false};
    const target=taskTarget(task);
    if(!target){generationError(Error('原 tag 已删除或修改，请重新生成'));return;}
    const existing=taskFor(target.message,target.block);if(existing)return existing.promise;
    task.hadPreviousRecord=Boolean(state(target.message,`${task.swipe}:${blockSlot(target.block)}`));
    running.add(task);
    task.promise=Promise.resolve().then(async()=>{
        if(egg===undefined&&settings.eggProfileEnabled&&(settings.promptConfig?.mode!=='builtin'||effectiveEnabled(settings.promptConfig,'egg'))){
            const current=taskTarget(task);
            const marker=settings.promptConfig?.params?.eggMarker||'';
            const parsed=current&&marker?parseGenerationBody(task.checked.text,task.checked.pattern,reasoningFormat(),marker):null;
            egg=Boolean(current&&parsed?.marked&&parsed.marked.start===current.block.start&&parsed.marked.raw===current.block.raw);
        }
        await settingsHost?.flush?.();await promptSaveTail;
        return startGeneration(task,{automatic,egg:egg===true});
    }).catch(generationError).finally(()=>{if(running.delete(task))renderAll();});
    return task.promise;
}
function tagEditor(message,block){
    const chat=currentChat(),swipe=message.swipe_id??0;
    return async prompt=>{
        const live=liveMessage(message);
        if(chat!==currentChat()||!live||(live.swipe_id??0)!==swipe)throw Error('聊天或分支已切换，请重新打开提示词');
        if(taskFor(live,block))throw Error('这个 tag 正在生图，请完成后再编辑');
        if(gen.streamActive&&gen.chat===chat&&live===latestImageMessage(ctx().chat))throw Error('请等待本次回复输出完成后再编辑');
        const next=editedTag(live.mes,block,prompt,messagePattern(live),{...reasoningFormat(),model:settings.profiles[settings.active].model});
        if(bindingReferences(next.block.prompt).length){
            await characterBindings.accept(live,next.block,{reassociate:true,sourceBlock:block});
            buildRequest(settings.profiles[settings.active],next.block.prompt,await characterBindings.resolve(live,next.block),{layout:next.block.layout});
        }else buildRequest(settings.profiles[settings.active],next.block.prompt,[],{layout:next.block.layout});
        const record=state(live,identity(live,block)),oldText=live.mes;
        live.mes=next.text;if(live.swipes)live.swipes[swipe]=next.text;
        moveSwipeImage(live,swipe,blockSlot(block),blockSlot(next.block),record);
        try{await inStage('chat-save',()=>ctx().saveChat());}
        catch(error){if(live.mes===next.text){live.mes=oldText;if(live.swipes)live.swipes[swipe]=oldText;moveSwipeImage(live,swipe,blockSlot(next.block),blockSlot(block),record);}throw error;}
        if(chat!==currentChat()||(live.swipe_id??0)!==swipe)return;
        const root=document.querySelector(`#chat .mes[mesid="${ctx().chat.indexOf(live)}"] .mes_text`);
        const old=[...(root?.querySelectorAll('.ika-image-card')||[])].find(card=>card.dataset.ikaKey===`${swipe}:${blockSlot(block)}`);
        if(old){old._cancelGesture?.();old.replaceWith(makeCard(live,next.block));}
        renderAll();generate(live,next.block);
    };
}
async function startGeneration(task,{automatic=false,egg=false}={}) {
    let target=taskTarget(task);
    if(!target)throw Error('聊天或 Tag 已切换，请重新生成');
    const {message,block}=target;
    const {profile,profileId,profileName,source:profileSource}=selectGenerationProfile(settings,{egg});
    task.profileSource=profileSource;
    // A reroll is a new generation with the currently selected profile.
    // Old requests stay immutable inside their image history versions.
    let bindings;
    if(bindingReferences(block.prompt).length){
        captureBindingTags();
        await characterBindings.settled(message,block);
        target=taskTarget(task);
        if(!target)throw Error('聊天或 Tag 已切换，请重新生成');
        bindings=await characterBindings.resolveLatest(target.message,target.block);
    }
    target=taskTarget(task);
    if(!target)throw Error('聊天或 Tag 已切换，请重新生成');
    const request=buildRequest(profile,block.prompt,bindings,{layout:block.layout});
    request.vibes=selectVibes(profile,settings.vibeLibrary);
    const storage=task.storage;
    attempted.add(`${task.chat}:${ctx().chat.indexOf(target.message)}:${identity(target.message,target.block)}`);
    const waiting=[...running].some(other=>other!==task&&other.request)||settings.cloudQueue;
    Object.assign(task,generationOptions(settings),{profileId,profileName,profile,request,status:'排队中',toolsEpoch:imageToolsEpoch});
    refreshTaskCard(task);
    if(waiting)notices.info('已加入生图队列','鱿鱿绘');
    return enqueue(async()=>{
        const sameTaskChat=()=>currentChat()===task.chat&&(!task.chatKey||typeof currentChatKey!=='function'||activeChatKey()===task.chatKey);
        const canBackgroundContinue=()=>!task.cancelled&&(typeof ownsSettings!=='function'||ownsSettings())&&(typeof isValidChatId==='function'?isValidChatId(task.chat):Boolean(task.chat))&&!sameTaskChat();
        let target=taskTarget(task);
        if(!settings.enabled)return;
        if(!target&&!canBackgroundContinue())return;
        if(automatic&&target&&!canAutoGenerate(ctx().chat,target.message,settings.mode,gen.streamActive))return;

        await prepareRoleStorage(storage);
        task.status='正在生图'; refreshTaskCard(task);
        const data=await requestImage(request,task,()=>{
            if(!settings.enabled)return false;
            if(canBackgroundContinue())return true;
            const target=taskTarget(task);
            return !!target&&(!automatic||canAutoGenerate(ctx().chat,target.message,settings.mode,gen.streamActive));
        });
        const url=await saveGeneratedImage(data,storage,`ika-${Date.now()}-${randomId()}`,{request,profile,profileName,profileId,tagPrompt:block.prompt});
        // Switching swipes does not invalidate an image already being generated.
        target=taskTarget(task,true);
        if(!target){
            if(!sameTaskChat()&&typeof pendingWritebacks==='object'&&pendingWritebacks){
                const staged=pendingWritebacks.add({chat:task.chatKey||task.chat,messageId:task.messageId,messageIndex:task.messageIndex,sendDate:task.sendDate,isUser:task.isUser,name:task.name,swipe:task.swipe,tag:task.tag,url,created:Date.now(),archive:storage.archive});
                if(staged)notices.success('后台生图完成，回到原聊天时将自动显示','鱿鱿绘');
                else notices.info('图片已保存至图库，但未能登记自动回写：'+url);
            }else{
                notices.info('图片已保存，但原消息已删除或修改：'+url);
            }
            return;
        }
        const slot=blockSlot(target.block);
        const liveRecord=state(target.message,`${task.swipe}:${slot}`);
        writeSwipeImage(target.message,task.swipe,slot,appendImageVersion(liveRecord,{url,created:Date.now(),archive:storage.archive}));
        // Show the result before waiting for ST's chat-save request.
        running.delete(task);renderAll();
        if(task.hadPreviousRecord&&task.toolsEpoch===imageToolsEpoch&&(target.message.swipe_id??0)===task.swipe){
            const root=document.querySelector(`#chat .mes[mesid="${ctx().chat.indexOf(target.message)}"] .mes_text`);
            const card=[...(root?.querySelectorAll('.ika-image-card')||[])].find(n=>n.dataset.ikaKey===identity(target.message,target.block));
            const tools=card?.querySelector('.ika-image-tools');if(tools)tools.hidden=false;
        }
        imageSaves++;try{await inStage('chat-save',()=>ctx().saveChat());}finally{imageSaves--;}
        notices.success('生图完成','鱿鱿绘');
    });
}
function selectedChatImage(message,block){
    const record=state(message,identity(message,block)),versions=imageVersions(record),wanted=Math.min(record?.selected??versions.length-1,versions.length-1);
    return versions[versions[wanted]?.deleted?versions.findLastIndex(v=>!v.deleted):wanted];
}
async function openChatImage(message,block,url){
    const chat=currentChat(),swipe=message.swipe_id??0,all=blocks(message),format=reasoningFormat();
    const resolve=item=>{
        const live=liveMessage(message);
        if(currentChat()!==chat||!live||(live.swipe_id??0)!==swipe)throw Error('聊天或分支已切换，请重新打开当前图片');
        const target=resolveGenerationTag(item.tag,live.mes,blocks(live),reasoningFormat());
        if(!target)throw Error('原提示词已删除或修改，请重新打开当前图片');
        return {message:live,block:target};
    };
    const gallery=all.flatMap((b,index)=>{
        const image=selectedChatImage(message,b);if(!image?.url||image.deleted)return [];
        return [{url:image.url,name:`本楼层插图 ${index+1}`,tag:captureGenerationTag(message.mes,all,b,format),bodyIndex:b.bodyIndex}];
    });
    const selected=gallery.find(item=>item.bodyIndex===block.bodyIndex);if(!selected)return;
    await openImage(url,undefined,gallery,{selected,navigationLabel:'本楼层图片',regenerate:async item=>{
        const target=resolve(item);await generate(target.message,target.block);
        // A completed request may belong to an inactive swipe. Never retarget it.
        try{const latest=resolve(item),image=selectedChatImage(latest.message,latest.block);if(image?.url&&!image.deleted)item.url=image.url;}catch{}
    }});
}
function updateCardProgress(card,task){
    const binding=cardBindings.get(card);
    if(!binding?.actions)return;
    let progress=card.querySelector('.ika-image-progress');
    if(task){
        if(!progress){
            progress=el('span',undefined,'ika-image-progress');
            progress.setAttribute('role','status');
            binding.actions.before(progress);
        }
        if(progress.textContent!==task.status)progress.textContent=task.status;
    }else progress?.remove();
    if(!binding.image)binding.actions.hidden=!!task;
}
function refreshTaskCard(task){
    const target=taskTarget(task);
    if(!target)return;
    const root=document.querySelector(`#chat .mes[mesid="${ctx().chat.indexOf(target.message)}"] .mes_text`);
    for(const card of root?.querySelectorAll('.ika-image-card')||[]){
        if(card.dataset.ikaKey===identity(target.message,target.block)&&cardBindings.get(card)?.message===target.message)
            updateCardProgress(card,taskFor(target.message,target.block));
    }
}
function cardView(message,block){
    const record=state(message,identity(message,block)),versions=imageVersions(record);
    const wanted=Math.min(record?.selected??versions.length-1,versions.length-1);
    const selected=versions[wanted]?.deleted?versions.findLastIndex(v=>!v.deleted):wanted;
    const status=JSON.stringify([selected,versions.map(v=>[v.url,!!v.deleted]),settings.rerollClicks]);
    return {versions,selected,current:versions[selected],status};
}
function applyImageControlsAppearance(card){
    const overlay=settings.imageControlsLayout==='overlay';
    card.classList.toggle('view-mode-overlay',overlay);
    card.classList.toggle('view-mode-flat',!overlay);
    const always=settings.imageControlsDisplay==='always';
    if(card.classList.contains('ika-controls-on-demand')===always)card.classList.remove('ika-controls-revealed');
    card.classList.toggle('ika-controls-on-demand',!always);
    card.dataset.ikaUiTheme=accountUiTheme(settings);
}
function makeCard(message,block,view=cardView(message,block),{lazy=true}={}) {
    const key=identity(message,block), card=el('div',undefined,'ika-image-card');
    const source={chat:currentChat(),swipe:message.swipe_id??0,text:message.mes,pattern:messagePattern(message),format:reasoningFormat()};
    card.dataset.theme=resolvedTheme();
    card.dataset.miaoKey=card.dataset.ikaKey=key;
    card.dataset.miaoPrompt=card.dataset.ikaPrompt=promptIdentity(imageBlockIdentity(block));
    card.dataset.miaoBodyIndex=card.dataset.ikaBodyIndex=String(block.bodyIndex);
    card.dataset.miaoOccurrence=card.dataset.ikaOccurrence=String(blocks(message).filter(b=>imageBlockIdentity(b)===imageBlockIdentity(block)).findIndex(b=>b.start===block.start));
    if(!block.prompt.trim()||block.layout?.metadataStatus==='blocked'){card.dataset.status=view.status;cardBindings.set(card,{message,text:source.text,controls:[]});card.append(el('p',block.layout?.error||'图片只有构图标记，没有 Tag 正文','ika-muted'));return card;}
    const {versions,selected,current,status}=view;
    const actions=el('div',undefined,'ika-image-tools');actions.hidden=true;
    const button=(label,fn,parent=actions,icon)=>{
        const b=el('button',icon?undefined:label,icon?'ika-image-icon-button':'ika-button');b.type='button';
        if(icon){setUIIcon(b,icon);b.setAttribute('aria-label',label);b.title=label;}
        bindButtonPress(b,()=>guard(fn)());
        parent.append(b);return b;
    };
    if(current?.url&&!current.deleted){
        applyImageControlsAppearance(card);
        actions.hidden=false;
        const image=el('img');image.alt='生成的剧情插图';bindImage(image,current.url,{lazy});image.draggable=false;image.tabIndex=0;image.setAttribute('role','button');
        const setRatio=(width,height)=>{if(width>0&&height>0&&Number.isFinite(width/height))setThemeSize(card,'image-ratio',String(width/height));};
        setRatio(current.request?.width,current.request?.height);
        image.addEventListener('load',()=>setRatio(image.naturalWidth,image.naturalHeight));
        if(image.complete)setRatio(image.naturalWidth,image.naturalHeight);
        image.setAttribute('aria-label',`剧情插图，${settings.rerollClicks===3?'三':'双'}击重新生成`);
        const activateImage=()=>{
            if(card.classList.contains('ika-controls-on-demand')&&!matchMedia('(hover: hover)').matches){
                card.classList.toggle('ika-controls-revealed');
            }else guard(()=>openChatImage(message,block,current.url))();
        };
        const cancelGesture=bindImageGesture(image,{getClicks:()=>settings.rerollClicks===3?3:2,
            onSingle:()=>{if(image.isConnected&&image.dataset.toolsEpoch===String(imageToolsEpoch))activateImage();},
            onReroll:()=>{const now=Date.now();if(taskFor(message,block)||now-lastGestureReroll<900)return;lastGestureReroll=now;guard(()=>generate(message,block,{source}))();}});
        image.addEventListener('pointerdown',()=>{image.dataset.toolsEpoch=String(imageToolsEpoch);});
        image.addEventListener('click',()=>{image.dataset.toolsEpoch??=String(imageToolsEpoch);});
        card._cancelGesture=cancelGesture;
        image.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activateImage();}});
        card.append(image);
        const menu=el('div',undefined,'ika-image-menu');actions.append(menu);
        const operations=el('div',undefined,'ika-image-operations');operations.setAttribute('role','group');operations.setAttribute('aria-label','图片操作');
        const setMenuOpen=open=>toggle.setAttribute('aria-expanded',String(open));
        const toggle=button('图片操作',()=>setMenuOpen(toggle.getAttribute('aria-expanded')!=='true'),menu,uiIcons.more);
        toggle.classList.add('ika-image-menu-toggle');setMenuOpen(false);
        menu.append(operations);
        menu.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'&&!card.classList.contains('ika-controls-on-demand')&&card.classList.contains('view-mode-overlay'))setMenuOpen(true);});
        menu.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'&&!operations.contains(document.activeElement))setMenuOpen(false);});
        menu.addEventListener('focusout',event=>{if(!menu.contains(event.relatedTarget))setMenuOpen(false);});
        menu.addEventListener('keydown',event=>{
            if(event.key!=='Escape'||!card.classList.contains('view-mode-overlay')||toggle.getAttribute('aria-expanded')!=='true')return;
            event.stopPropagation();toggle.focus();setMenuOpen(false);
        });
        const available=versions.map((version,index)=>({version,index})).filter(({version})=>version.url&&!version.deleted);
        if(available.length>1){
            const navigation=el('nav',undefined,'ika-version-nav');navigation.setAttribute('aria-label','图片版本');actions.append(navigation);
            const switchTo=async offset=>{
                // Cards may outlive their captured record after chat state updates.
                const currentMessage=liveMessage(message);if(!currentMessage)return;
                const occurrence=Number(card.dataset.ikaOccurrence),matching=blocks(currentMessage).filter(item=>imageBlockIdentity(item)===imageBlockIdentity(block)),currentBlock=matching[occurrence];
                if(!currentBlock)return;
                const currentKey=identity(currentMessage,currentBlock),live=state(currentMessage,currentKey);if(!live||!selectImageVersion(live,offset))return;
                writeSwipeImage(currentMessage,currentMessage.swipe_id??0,blockSlot(currentBlock),live);
                const replacement=makeCard(currentMessage,currentBlock,undefined,{lazy:false});const tools=replacement.querySelector('.ika-image-tools');if(tools)tools.hidden=false;
                replaceImageCard(card,replacement,currentMessage,currentBlock);await ctx().saveChat();
            };
            button('上一张',()=>switchTo(-1),navigation,uiIcons.back);
            const count=el('span',`${available.findIndex(item=>item.index===selected)+1} / ${available.length}`,'ika-version-count');count.setAttribute('aria-live','polite');navigation.append(count);
            button('下一张',()=>switchTo(1),navigation,uiIcons.expand);
        }
        button('重新生成',()=>generate(message,block,{source}),operations,uiIcons.reroll);
        button('查看提示词',async()=>{const record=(await imageStorage.getMetadata(current.url))?.record??current;return showPrompt(record.tagPrompt??block.prompt,record.request?.vibes,record.profileName,false,true,tagEditor(message,block));},operations,uiIcons.prompt);
        button('下载图片',()=>downloadImage(current.url),operations,uiIcons.download);
        button('放大查看',()=>openChatImage(message,block,current.url),operations,uiIcons.zoom);
        const remove=button('删除当前图',async()=>{
            if(remove.disabled)return;remove.disabled=true;
            try{
                const {folder}=await storedLocation(current.url);await deleteImages(folder,[current.url]);
            }catch(error){notices.error(String(error.message||error),'删除失败',{escapeHtml:true});}
            finally{remove.disabled=false;}
        },operations,uiIcons.trash);
    }else{
        actions.hidden=false;button('生成插图',()=>generate(message,block,{source}));
        button('查看提示词',()=>{
            const profile=settings.profiles[settings.active],enabled=profileVibeEnabled(profile);
            const policy=settings.profileSelectionMode==='random'||settings.eggProfileEnabled?`普通图：${settings.profileSelectionMode==='random'?'生成时从随机池选取 1 个配置':profile.name}${settings.eggProfileEnabled?'；最后一张：'+(settings.profiles.find(p=>p.id===settings.eggProfileId)?.name||'需重新选择'):''}`:'';
            return showPrompt(block.prompt,enabled?(profile.vibes||[]).map(v=>({...v,name:settings.vibeLibrary?.find(item=>item.id===v.id)?.name||v.name||v.id})):[],profile.name,true,enabled,tagEditor(message,block),policy);
        });
    }
    card.dataset.status=status;
    card.append(actions);
    cardBindings.set(card,{message,text:source.text,actions,image:card.querySelector('img'),versionLabel:card.querySelector('.ika-version-count')?.textContent,controls:[...card.querySelectorAll('img,button')]});
    updateCardProgress(card,taskFor(message,block));
    return card;
}
function collectVisibleText(root) {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];let text='',n;
    const customTag=reasoningFormat().prefix?.match(/^<([\w-]+)>$/)?.[1]?.toLowerCase();
    while((n=walker.nextNode())) { if(n.parentElement.closest('.ika-image-card,.mes_reasoning,.mes_reasoning_details,think,thinking,analysis,reasoning,imgthink,imagethink')||(customTag&&n.parentElement.closest(customTag)))continue; if(nodes.length)text+='\n';nodes.push({n,start:text.length});text+=n.textContent; }
    return {nodes,text};
}
function sourceText(value) {
    return stripMarkdownFormatting(value).replace(/\s/g,'').toLowerCase();
}
function insertionOffset(text,message,block) {
    const visible=[],offsets=[];
    for(let i=0;i<text.length;i++)if(!/\s/.test(text[i])){visible.push(text[i].toLowerCase());offsets.push(i);}
    const compact=visible.join('');
    if(!compact.length)return 0;
    const masked=maskReasoning(message.mes,reasoningFormat());
    const prefix=sourceText(masked.slice(0,block.start)),suffix=sourceText(masked.slice(block.start+block.raw.length));
    const seek=(expected,fromEnd,from=0)=>{
        for(let size=Math.min(96,expected.length);size>=1;size-=size>8?Math.min(8,size-8):1){
            const needle=fromEnd?expected.slice(-size):expected.slice(0,size),at=fromEnd?compact.lastIndexOf(needle):compact.indexOf(needle,from);
            if(size<8&&compact.indexOf(needle)!==compact.lastIndexOf(needle))continue;
            if(at>=0)return {at,end:at+needle.length};
        }
        return null;
    };
    const before=seek(prefix,true),after=seek(suffix,false,before?.end||0);
    if(before&&after&&before.end<=after.at)return offsets[before.end-1]+1;
    if(before)return offsets[before.end-1]+1;
    if(after)return offsets[after.at];
    return null;
}
function insertAtTextOffset(root,nodes,offset,node) {
    if(!nodes.length)return false;
    const target=nodes.find(item=>offset<=item.start+item.n.length)||nodes.at(-1);
    const local=Math.max(0,Math.min(target.n.length,offset-target.start));
    const range=document.createRange();range.setStart(target.n,local);range.collapse(true);range.insertNode(node);return true;
}
function replaceLiteral(root,literal,node,message,block) {
    const {nodes,text}=collectVisibleText(root);
    const protocol=messageProtocol(message);
    const visible=maskReasoning(text,reasoningFormat());
    let found=renderedBlockRange(visible,literal,protocol.start,protocol.end);
    if(!found){
        const decoded=document.createElement('textarea');decoded.innerHTML=literal;
        found=renderedBlockRange(visible,decoded.value,protocol.start,protocol.end);
    }
    // Use the host formatter for entities, emphasis and other Markdown changes.
    // Formatting a fragment cannot overwrite the original message text.
    if(!found&&typeof ctx().messageFormatting==='function'){
        const fragment=document.createElement('div');
        fragment.innerHTML=ctx().messageFormatting(literal,message.name,!!message.is_system,!!message.is_user,ctx().chat.indexOf(message));
        const formatted=collectVisibleText(fragment).text;
        if(formatted.trim())found=renderedBlockRange(visible,formatted,protocol.start,protocol.end);
    }
    if(found){
        const {start,end}=found,a=nodes.find(x=>x.start+x.n.length>start),b=nodes.find(x=>x.start+x.n.length>=end);
        if(a&&b){const range=document.createRange();range.setStart(a.n,start-a.start);range.setEnd(b.n,end-b.start);range.deleteContents();range.insertNode(node);return true;}
    }
    if(/<[^>]+>/.test(protocol.start+protocol.end))return false;
    // Regex or Markdown may remove the captured text from the rendered DOM.
    // Anchor the button between the nearest surviving text before and after it.
    const offset=insertionOffset(text,message,block);
    const inserted=offset!==null&&insertAtTextOffset(root,nodes,offset,node);
    if(!inserted){
        const cards=[...root.querySelectorAll('.ika-image-card')],index=block.bodyIndex;
        const previous=cards.filter(card=>Number(card.dataset.ikaBodyIndex)<index).sort((a,b)=>Number(b.dataset.ikaBodyIndex)-Number(a.dataset.ikaBodyIndex))[0];
        const next=cards.filter(card=>Number(card.dataset.ikaBodyIndex)>index).sort((a,b)=>Number(a.dataset.ikaBodyIndex)-Number(b.dataset.ikaBodyIndex))[0];
        if(previous)previous.after(node);else if(next)next.before(node);
        else if(!text.trim())root.append(node);
        else return false;
    }
    return true;
}
function captureBindingTags(){
    const capture=gen.bindingCapture;if(!capture||capture.chat!==currentChat())return;
    for(const message of [latestImageMessage(ctx().chat)].filter(Boolean))for(const block of blocks(message)){
        if(!bindingReferences(block.prompt).length)continue;
        const slot=snapshotSlot(message.swipe_id??0,block),tail=capture.tail,existing=capture.existing.get(message)||(tail?.text&&message.mes.startsWith(tail.text)&&message.name===tail.name&&(message.swipe_id??0)===tail.swipe?tail.slots:undefined);
        if(existing?.has(slot)||message[snapshotField(message,slot)]?.[slot])continue;
        const attempted=capture.attempted.get(message)||new Set();capture.attempted.set(message,attempted);if(attempted.has(slot))continue;attempted.add(slot);
        void characterBindings.accept(message,block,{frozenBindings:capture.bindings}).catch(generationError);
    }
}
// Keep the displayed image and its controls live while the next version loads.
function replaceImageCard(old,card,message,block){
    old.querySelector('.ika-image-stage')?.remove();
    const previous=old.querySelector('img'),image=card.querySelector('img');
    const commit=()=>{
        if(previous&&image)card.classList.toggle('ika-controls-revealed',old.classList.contains('ika-controls-revealed'));
        updateCardProgress(card,taskFor(message,block));
        old._cancelGesture?.();
        old.replaceWith(card);
    };
    if(!previous?.naturalWidth||!image||old.dataset.ikaKey!==card.dataset.ikaKey||
        previous.dataset.ikaOriginalUrl===image.dataset.ikaOriginalUrl){commit();return;}
    const stage=el('span',undefined,'ika-image-stage');
    stage.inert=true;
    const finish=()=>{
        image.removeEventListener('load',finish);
        image.removeEventListener('error',finish);
        if(!stage.isConnected||stage.parentNode!==old)return;
        card.prepend(image);
        commit();
    };
    image.addEventListener('load',finish,{once:true});
    image.addEventListener('error',finish,{once:true});
    stage.dataset.status=card.dataset.status;
    stage.append(image);
    old.append(stage);
}
function renderAll() {
    captureBindingTags();
    chatObserver?.disconnect();
    try{
    document.querySelectorAll('#chat .mes').forEach(mes=>{
        const index=mes.getAttribute('mesid');if(index===null||!/^\d+$/.test(index))return;
        const message=ctx().chat[Number(index)],root=mes.querySelector('.mes_text');
        if(!message||!root)return;
        // The host replaces .mes_text with its editor. Never insert cards into it.
        if(mes.querySelector('textarea.edit_textarea,#curEditTextarea')){
            mes.querySelectorAll('.ika-image-card').forEach(card=>{card._cancelGesture?.();card.remove();});return;
        }
        // Streaming markdown is continually rebuilt by ST. Generate in the
        // background and insert cards only after its final message render.
        if(gen.isStreamingCurrent()&&message===latestImageMessage(ctx().chat))return;
        const found=blocks(message),existing=[...root.querySelectorAll('.ika-image-card')],used=new Set();
        for(const block of found) {
            const view=cardView(message,block),key=identity(message,block),prompt=promptIdentity(imageBlockIdentity(block));
            const candidates=existing.filter(n=>!used.has(n)&&(n.dataset.ikaPrompt??n.dataset.ikaKey?.replace(/^\d+:(?:body:)?\d+:/,''))===prompt);
            const occurrence=String(found.filter(b=>imageBlockIdentity(b)===imageBlockIdentity(block)).indexOf(block));
            const old=candidates.find(n=>n.dataset.ikaOccurrence===occurrence)||existing.find(n=>!used.has(n)&&n.dataset.ikaKey===key)||candidates[0];
            if(!old){
                const card=makeCard(message,block,view);
                // Host formatting may remove both the tag and its neighboring text.
                if(!replaceLiteral(root,block.raw,card,message,block)&&view.current?.url&&!view.current.deleted)root.append(card);
                continue;
            }
            used.add(old);
            old.dataset.theme=resolvedTheme();
            const bound=cardBindings.get(old),stage=old.querySelector('.ika-image-stage');
            if(bound?.image)applyImageControlsAppearance(old);
            const controls=[...old.querySelectorAll('img,button')].filter(n=>!stage?.contains(n));
            const boundHere=bound?.message===message&&bound.text===message.mes&&bound.controls.length===controls.length&&bound.controls.every(n=>old.contains(n));
            if(boundHere&&old.dataset.ikaKey===key){
                updateCardProgress(old,taskFor(message,block));
                if(old.dataset.status===view.status&&bound.versionLabel===old.querySelector('.ika-version-count')?.textContent&&bound.image?.dataset.ikaOriginalUrl===(view.current?.deleted?undefined:view.current?.url)){
                    stage?.remove();continue;
                }
                if(stage?.dataset.status===view.status)continue;
            }
            const keepDisplayed=boundHere&&view.versions.some(v=>!v.deleted&&v.url===bound.image?.dataset.ikaOriginalUrl);
            // The replacement starts out hidden while the visible version stays in place.
            const card=makeCard(message,block,view,{lazy:!keepDisplayed});
            if(keepDisplayed)replaceImageCard(old,card,message,block);
            else {old._cancelGesture?.();old.replaceWith(card);}
        }
        for(const old of existing)if(!used.has(old)){old._cancelGesture?.();old.remove();}
    });
    }finally{observeChat();}
}
function observeChat(){
    // Some hosts replace #chat or mount it after extensions have initialized.
    if(!chatRootObserver){
        chatRootObserver=new MutationObserver(()=>{
            const root=document.getElementById('chat');if(root===observedChat)return;
            chatObserver?.disconnect();observedChat=null;observeChat();scheduleRender(false);
        });
        chatRootObserver.observe(document.body,{childList:true,subtree:true});
    }
    const root=document.getElementById('chat');if(!root)return;
    if(!chatObserver)chatObserver=new MutationObserver(records=>{
        const external=records.some(r=>{
            if(r.type==='attributes')return r.attributeName!=='src'||!r.target.closest('.ika-image-card');
            if(r.target.closest?.('.ika-image-progress'))return false;
            const changed=[...r.addedNodes,...r.removedNodes];
            return !changed.length||!changed.every(n=>n.matches?.('.ika-image-progress'));
        });
        if(external)scheduleRender(false);
    });
    observedChat=root;chatObserver.observe(observedChat,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['src','mesid']});
}

async function readPanelSettings(){
    const remote=await readHostExtensionSettings({
        fetchSettings:fetchHostSettings,
        isCurrent:ownsSettings,
        readError:'设置读取失败，草稿保留',
        formatError:'无法核实账户设置',
    });
    return remote[ID]||{};
}
const LIVE_PROMPT_KEYS=new Set(['promptConfig','startTag','endTag','pattern']);
async function persistPanelPatch(patch,base,remote){
        if(!ownsSettings())throw new SaveCancelledError();
        remote??=await readPanelSettings();
        const keys=[...new Set(patch.map(item=>item.path[0]))],pick=value=>Object.fromEntries(keys.map(key=>[key,structuredClone(value[key])]));
        const before=pick(base),remoteFields=Object.fromEntries(keys.map(key=>[key,structuredClone(remote[key]===undefined?base[key]:remote[key])])),desired=pick(applyConfigPatch(base,patch));let candidate;
        try{candidate=mergePromptChanges(before,remoteFields,desired,panelSettingsPatch);}catch(error){error.message='设置存在并发冲突，当前草稿保留，请重新加载最新设置后处理';error.latest=remoteFields;throw error;}
        // Preserve untouched keys saved by other windows so ST's whole-object saveSettings() cannot revert them.
        const fullCandidate={};
        for(const [key,value] of Object.entries(remote))if(!keys.includes(key)&&value!==undefined)fullCandidate[key]=value;
        for(const key of keys)if(candidate[key]!==undefined)fullCandidate[key]=structuredClone(candidate[key]);
        const mergePreviews=()=>{
            for(const p of fullCandidate.profiles||[]){
                const live=settings.profiles.find(item=>item.id===p.id);
                if(live?.preview&&(keys.includes('profiles')||!p.preview||(live.preview.created||0)>(p.preview.created||0)))p.preview=structuredClone(live.preview);
            }
        };
        try{await saveCoordinator.submit({key:'panel-auto',prepare:()=>{mergePreviews();syncSettingsView();pendingPanel=fullCandidate;extension_settings[ID]=pendingView;},verifyPersisted:verifyFields(pick,candidate),onConfirmed:()=>{
            mergePreviews();
            for(const [key,value] of Object.entries(fullCandidate)){
                if(!keys.includes(key)&&LIVE_PROMPT_KEYS.has(key))continue;
                settings[key]=keys.includes(key)?structuredClone(value):value;
            }
            for(const key of keys)if(candidate[key]===undefined)delete settings[key];
            pendingPanel=null;syncSettingsView();
            if(keys.includes('connectionRevision')||keys.includes('naiConnection'))overviewSummaries.generation.invalidate();
            if(keys.some(key=>key!=='uiTheme'&&key!=='uiThemeMigrationVersion'))refreshPrompt();
        }});}
        catch(error){if(error.status!=='unconfirmed'){pendingPanel=null;syncSettingsView();}throw error;}
 }
function enqueueSettingsWrite(run){
    const job=settingsWriteTail.catch(()=>{}).then(run);
    settingsWriteTail=job;
    return job;
}
function savePanelSettingsPatch(patch,base){
    return enqueueSettingsWrite(()=>persistPanelPatch(patch,base));
}
let themeInitialization;
function initializeUiTheme(){
    if(themeInitialization)return themeInitialization;
    themeInitialization=enqueueSettingsWrite(async()=>{
        const remote=await readPanelSettings();
        if(remote.uiThemeMigrationVersion===1){
            settings.uiTheme=remote.uiTheme;
            settings.uiThemeMigrationVersion=1;
            return;
        }
        await persistPanelPatch([
            {path:['uiTheme'],value:'splatoon3'},
            {path:['uiThemeMigrationVersion'],value:1},
        ],remote,remote);
    }).finally(()=>{themeInitialization=null;});
    // Concurrent callers share the read. Reopening later samples the current account again.
    return themeInitialization;
}
function savePromptConfig(next,options={}){
    const base=settings.promptConfig,patch=base?.treeRevision===5&&next.treeRevision===5?intendedConfigPatch(base,next,options.paths):null;
    const job=enqueueSettingsWrite(()=>{
        const candidate=patch?applyConfigPatch(settings.promptConfig,patch):next;
        return persistPromptConfig(candidate,options);
    });
    promptSaveTail=job;
    return job;
}
async function persistPromptConfig(next,{inject=true}={}){
    let revision,publication=Promise.resolve();
    // Reject external edits instead of overwriting another tab's prompt configuration.
    const baseline=settings.promptConfig;
    let remoteBase=null;
    if(promptStarted&&baseline){
        const remoteAll=(await readHostExtensionSettings({
            fetchSettings:fetchHostSettings,
            isCurrent:ownsSettings,
            readError:'无法读取最新提示词配置，草稿保留，请重试',
            formatError:'无法确认最新提示词配置，草稿保留，请重新加载',
        }))[ID];
        const remote=remoteAll?.promptConfig;
        if(!remote)throw Error('无法确认最新提示词配置，草稿保留，请重新加载');
        next=mergePromptChanges(promptConfigForComparison(baseline),promptConfigForComparison(remote),promptConfigForComparison(next));if(Object.hasOwn(remote,'migrationArchive'))next.migrationArchive=remote.migrationArchive;
        remoteBase=Object.fromEntries(Object.entries(remoteAll).filter(([k,v])=>!LIVE_PROMPT_KEYS.has(k)&&v!==undefined).map(([k,v])=>[k,structuredClone(v)]));
    }
    const hadPendingPanel=Boolean(pendingPanel);
    try{await savePromptCandidate(next,{
        isCurrent:()=>ownsSettings()&&revision===promptRevision,
        persist:(candidate,{confirm})=>{revision=++promptRevision;return saveCoordinator.submit({key:'prompt',
            prepare:()=>{syncSettingsView();pendingPrompt=candidate;if(remoteBase&&!hadPendingPanel)pendingPanel=remoteBase;extension_settings[ID]=pendingView;},
            verifyPersisted:verifyFields(s=>({promptConfig:promptConfigForComparison(s.promptConfig),startTag:s.startTag,endTag:s.endTag,pattern:s.pattern}),{promptConfig:promptConfigForComparison(candidate),startTag:candidate.capture.start,endTag:candidate.capture.end,pattern:delimiterPattern(candidate.capture.start,candidate.capture.end)}),
            isCurrent:()=>revision===promptRevision,
            onConfirmed:confirm,
        });},
        commit:candidate=>{
            if(remoteBase&&!hadPendingPanel){for(const [k,v] of Object.entries(remoteBase))settings[k]=structuredClone(v);pendingPanel=null;}
            settings.promptConfig=structuredClone(candidate);settings.startTag=candidate.capture.start;settings.endTag=candidate.capture.end;settings.pattern=delimiterPattern(settings.startTag,settings.endTag);promptConfigReady=true;pendingPrompt=null;if(ownsSettings())syncSettingsView();
            if(promptStarted||inject)publication=promptInjection.reload();
            // Attach immediately: late persistence confirmation must not create an unhandled rejection.
            publication.catch(()=>{promptConfigReady=false;promptInjection.clear();});
        },
    });}catch(error){if(revision===promptRevision&&error.status!=='unconfirmed'){pendingPrompt=null;if(remoteBase&&!hadPendingPanel)pendingPanel=null;if(ownsSettings())syncSettingsView();}throw error;}
    try{await publication;promptExternalStale=false;}catch(error){promptConfigReady=false;promptInjection.clear();throw promptConfigError('publish',Error('已保存，注入更新失败，请重试：'+error.message));}
}
async function readRemotePromptConfig(){
    const remote=(await readHostExtensionSettings({
        fetchSettings:fetchHostSettings,
        isCurrent:ownsSettings,
        readError:'无法读取最新提示词配置',
        formatError:'最新提示词配置缺失',
    }))[ID]?.promptConfig;
    if(!remote)throw Error('最新提示词配置缺失');
    return remote;
}
async function reloadPromptConfig(){
    if(gen.chat)throw Error('请等待当前生成结束后读取最新配置');await promptSaveTail.catch(()=>{});const remote=await readRemotePromptConfig();
    if(remote.treeRevision!==5)throw Error('其他页面配置需要升级，请重新加载宿主后处理');
    const candidate=migrateTreeSettings(remote);settings.promptConfig=structuredClone(candidate);settings.startTag=candidate.capture.start;settings.endTag=candidate.capture.end;settings.pattern=delimiterPattern(settings.startTag,settings.endTag);promptConfigReady=true;try{await promptInjection.reload();}catch(error){promptConfigReady=false;throw error;}promptExternalStale=false;promptSaveTail=Promise.resolve();
}
async function detectPromptChanges(){
    if(!promptStarted||!promptConfigReady||pendingPrompt||gen.chat||!ownsSettings()||document.hidden)return;
    try{const remote=await readRemotePromptConfig();if(!pendingPrompt&&!jsonEqual(promptConfigForComparison(remote),promptConfigForComparison(settings.promptConfig))){promptExternalStale=true;settingsHost?.dispatchEvent(new Event('ika-prompt-external'));}}catch{/* Read failures never authorize overwriting server settings. */}
}
window.addEventListener('focus',detectPromptChanges,{signal:bootController.signal});document.addEventListener('visibilitychange',detectPromptChanges,{signal:bootController.signal});
async function readPromptParameters(){return promptParameters(settings.promptConfig);}
async function savePromptParameters(values,expected){
    if(Object.keys(values).some(k=>expected&&expected[k]!==settings.promptConfig.params[k]))throw Error('提示词参数已改变，请读取最新配置后重试');
    const next=updatePromptParameters(settings.promptConfig,values);
    await savePromptConfig(next,{paths:Object.keys(values).map(key=>['params',key])});return readPromptParameters();
}
let resourceInstallPromise=null;
function installDefaults({manual = false} = {}) {
    if (!resourceInstallPromise) resourceInstallPromise = (async () => {
        const response = await checkedFetch('regex-install', new URL('assets/regex.json', base));
        const rules = await response.json();
        const installed = await installBundledRegex(rules, {
            read: () => getScriptsByType(SCRIPT_TYPES.GLOBAL, {allowedOnly:false}),
            write: next => {
                if (!ownsSettings()) throw new SaveCancelledError();
                return saveScriptsByType(next, SCRIPT_TYPES.GLOBAL);
            },
            confirmReplace: manual ? count => confirmSettings(
                `检测到 ${count} 条本扩展的正则。重新导入会用内置版本覆盖这些规则的修改及启用状态，并清理重复项。继续吗？`,
                '重新导入正则', {confirmLabel:'重新导入'},
            ) : undefined,
        });
        if (!installed) return;
        settings.installed = true;
        await persistSettings({key:'installed', select:s=>s.installed});
        if (manual) notices.success(`已导入 ${rules.length} 条内置正则`);
    })().finally(() => { resourceInstallPromise = null; });
    return resourceInstallPromise;
}
function resolvedTheme(){return 'host';}
function applyTheme() {
    document.querySelectorAll('.ika-settings,.ika-image-card').forEach(n=>n.dataset.theme=resolvedTheme());
}
async function saveCapture(start,end) {
    if(gen.chat&&gen.protocolLocked)throw Error('本轮生成使用固定捕捉协议，请等待生成结束后修改标签');
    validateCaptureProtocol({start,end},settings.promptConfig.params.eggMarker,reasoningFormat());
    const old={start:settings.startTag,end:settings.endTag},chatId=currentChat();
    await savePromptConfig({...settings.promptConfig,capture:{start,end}});
    if(currentChat()!==chatId){renderAll();return;}
    for(const message of ctx().chat){message.extra??={};for(let swipe=0;swipe<Math.max(1,message.swipes?.length||0);swipe++)(message.extra[captureField(message.extra,swipe)]??={})[swipe]??=old;}
    await ctx().saveChat();renderAll();
}
async function downloadImage(url,name='ika-image.png') {
    const file=await imagePresentation.file({url,name});return saveFile(file.blob,file.name);
}
async function saveFile(blob,name){
    if(isTT()&&typeof hostUtils.download==='function')return hostUtils.download(blob,name,blob.type,{throwOnFailure:true});
    const objectURL=URL.createObjectURL(blob);
    const link=el('a');link.href=objectURL;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectURL),60000);
}
async function exportPromptFile(profile){
    const bundle=Array.isArray(profile),snapshots=structuredClone(bundle?profile:[profile]);
    if(!snapshots.length||snapshots.length>100)throw Error('配置包需包含 1～100 个串');
    const items=snapshots.map(snapshot=>promptFileData(snapshot));
    const data=bundle?promptBundleData(items):items[0],blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),name=bundle?`配置包-${items.length}串.json`:promptFilename(data.name);
    if(blob.size>(bundle?PROMPT_BUNDLE_LIMIT:PROMPT_FILE_LIMIT))throw Error(bundle?'配置包不能超过 20 MB':'画师串文件不能超过 1 MB');
    return prepareFileDownload(blob,name);
}
function prepareFileDownload(blob,name){
    const ios=isTT()&&(window.__TAURITAVERN_HOST__?.platform==='ios'||/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    if(!ios)return saveFile(blob,name);
    const file=new File([blob],name,{type:blob.type}),result={name,save:()=>saveFile(file,name),copy:async()=>{
        if(typeof hostUtils.copyText==='function')await hostUtils.copyText(name);else await navigator.clipboard.writeText(name);
        notices.success('文件名已复制');
    }};
    // Start Web Share from the prepared file's button to retain the required user gesture.
    try{if(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]}))result.share=async()=>{
        try{await navigator.share({files:[file],title:name});}catch(error){if(error.name!=='AbortError')throw error;}
    };}catch{}
    return result;
}
async function downloadImages(images){
    const ios=window.__TAURITAVERN_HOST__?.platform==='ios'||/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
    if(ios&&images.length>1&&settingsPopup?.dlg)return showImageBatchExport({parent:settingsPopup.dlg,images,prepareFile:image=>imagePresentation.file(image),saveFile,makeZip:async files=>{
        if(!globalThis.JSZip)await import('/lib/jszip.min.js');const zip=new JSZip();for(const file of files){let name=file.name,n=1;while(zip.file(name))name=file.name.replace(/(\.[^.]+)$/,`-${++n}$1`);zip.file(name,file.blob);}return zip.generateAsync({type:'blob',compression:'STORE'});
    }});
    return downloadImageSelection(images,{getFile:imagePresentation.file,saveBlob:saveFile});
}
function imageRecord(url){
    const path=value=>{try{return localImagePath(value);}catch{return value;}};
    for(const message of ctx().chat)for(const {record} of swipeImageRecords(message))for(const version of imageVersions(record))if(path(version.url)===path(url))return version;
    for(const profile of settings.profiles)if(profile.preview?.url&&path(profile.preview.url)===path(url))return {profileName:profile.name,...profile.preview};
}
const {openImage}=createImageViewer({
    showPopup,
    textPopupType:POPUP_TYPE.TEXT,
    bindImage,
    imageStorage,
    imageRecord,
    storedLocation,
    deleteImages,
    guard,
});
async function queueStatus() {
    const url=validateQueueURL(settings.queueUrl);
    return requestQueue(url+'/ping');
}
async function requestImage(request,task,canContinue) {
    const scope=task||generationOptions(settings);
    const assertKey=()=>{if(getCurrentUserHandle()!==directUser)throw Error('酒馆用户已切换，请刷新页面后重试');assertConnection(settings,scope);};
    const timeoutMs=generationTimeoutSeconds(scope.generationTimeoutSeconds)*1000;
    request=structuredClone(request);
    const valid=()=>{assertKey();return canContinue?.()??true;};
    const onStatus=status=>{if(task){task.status=status;task.onStatus?.(status);if(running.has(task))refreshTaskCard(task);}};
    const directRoute=usesDirectGeneration(scope,isTT(),request.vibes,request.naiCharacters,request.cfg_rescale);
    const run=async()=>{
        onStatus('准备中');
        const prepared=await prepareGeneration(async()=>{
            if(directRoute)return direct.prepareGenerate(request,{expectedKeyHash:scope.keyHash,connection:scope});
            const headers=ctx().getRequestHeaders(),body=JSON.stringify(request);
            return {source:'tavern-generation',send:signal=>checkedFetch('tavern-generation','/api/novelai/generate-image',{method:'POST',headers,body,signal}).then(response=>response.text()),postprocess:data=>{
                data=data.trim();if(!data||data.startsWith('{')||data.startsWith('<'))throw Error('酒馆生图接口未返回有效图片');return data;
            }};
        },{canContinue:valid});
        const generate=async controls=>{
            await waitForGeneration({canContinue:valid,onStatus});
            notices.info('正在生图','鱿鱿绘');
            return sendPrepared(prepared,{...controls,canContinue:valid,timeoutMs});
        };
        return runGenerationTask({scope,generate,canContinue:valid,onStatus:retryStatus,
            queueOptions:{requestJSON:requestQueue,generationTimeoutMs:timeoutMs,
                onReleaseError:()=>notices.info('队列连接中断，占用将自动到期释放')}});
    };
    let notified=false;
    const retryStatus=(status,error)=>{
        onStatus(status);if(error&&!notified){notified=true;notices.info(`生图请求被明确拒绝（HTTP ${error.status}），等待本地自动重试`,'鱿鱿绘');}
    };
    return run();
}
const translatePrompt=createPromptTranslator({getHeaders:()=>ctx().getRequestHeaders()});
const showPrompt=createPromptViewer({showPopup,textPopupType:POPUP_TYPE.TEXT,translatePrompt});
async function importVibeFiles(files,options){
    const items=await readVibeFiles(files,options);
    const result=await direct.import({data:{vibes:items}});

    notices.success(`已导入 ${result.length} 个 Vibe`);return result;
}
async function exportVibeFiles(ids){
    const {blob,name}=await createVibePackage(await direct.export(ids));
    return prepareFileDownload(blob,name);
}
const canonicalRef=url=>canonicalImageRef(url,location.href);
async function imageAPI(endpoint,body) {
    const res=await checkedFetch(endpoint==='delete'?'image-delete':'image-list','/api/images/'+endpoint,{method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify(body)},{fetchImpl:hostFetch});
    return res;
}
function checkMigrationScope(){if(!ownsSettings())throw new SaveCancelledError();}
async function savedExtensions(){
    return readHostExtensionSettings({
        fetchSettings:fetchHostSettings,
        isCurrent:ownsSettings,
        readError:status=>`宿主读取失败（HTTP ${status}）`,
        formatError:'无法读取当前账号设置',
    });
}
async function migrationPreview(source){
    const saved=await savedExtensions();
    const input=await readMigrationSource(source,saved[source]);
    const base={profiles:structuredClone(settings.profiles),vibeLibrary:structuredClone(settings.vibeLibrary)};
    async function readLibrary(index){
        const library=[];
        for(const item of index){checkMigrationScope();library.push(await direct.readMigrationVibe(item.id));}
        return library;
    }
    const library=await readLibrary(base.vibeLibrary);
    const preview=await compareMigration(source,input,base.profiles,library,base.vibeLibrary);
    checkMigrationScope();
    return {...preview,commit:choice=>enqueueSettingsWrite(async()=>{
        const latest=(await savedExtensions()).ika;
        if(!latest||!jsonEqual(latest.profiles,base.profiles)||!jsonEqual(latest.vibeLibrary??[],base.vibeLibrary))throw Error('目标库已变化，请重新比对');
        return commitMigration({source,input,choice,profiles:latest.profiles,library:await readLibrary(latest.vibeLibrary??[]),index:base.vibeLibrary,check:checkMigrationScope,
            stage:direct.stageMigrationVibe,
            commit:async(added,summaries)=>{
                const updated=new Map(base.vibeLibrary.map(v=>[v.id,v]));
                for(const v of summaries)updated.set(v.id,v);
                const patch=[];
                if(added.length)patch.push({path:['profiles'],value:[...base.profiles,...added]});
                if(summaries.length)patch.push({path:['vibeLibrary'],value:[...updated.values()]});
                if(patch.length)await persistPanelPatch(patch,base);
            }
        });
    })};
}
function readFullGallery({force=false}={}){
    checkMigrationScope();
    if(!force&&galleryCache)return Promise.resolve(galleryCache);
    if(force){galleryEpoch++;fullGallery=null;galleryCache=null;}
    if(!fullGallery){
        const token=galleryEpoch;
        const publish=overviewSummaries.images.capture();
        const job=readGallery(undefined,true).then(result=>{
            if(result.complete&&token===galleryEpoch){
                galleryCache=result;
                publish(String(result.items.length));
            }
            return result;
        }).finally(()=>{if(fullGallery===job)fullGallery=null;});
        fullGallery=job;
    }
    return fullGallery;
}
async function listImages(options){return (await readFullGallery(options)).items;}
async function listFolderImages(folder){return (await readGallery(folder,false)).items;}
async function readGallery(directory,includeBrowser){
    checkMigrationScope();
    const result=await galleryInventory({current:settings,legacy:extension_settings.miao_nai_image,origin:location.href,
        listDirectories:async()=>(await imageAPI('folders',{})).json(),
        listNames:async folder=>(await imageAPI('list',{folder,sortField:'date',sortOrder:'desc'})).json(),
        directory,listBrowser:includeBrowser?()=>browserStorage.list():undefined,
        exists:async url=>{const response=await hostFetch(url,{method:'HEAD'});if(!response.ok&&response.status!==404)throw Error();return response.ok;}
    });
    checkMigrationScope();
    if(result.issues.length)notices.warning(result.issues.join('；'));
    return result;
}
function indexChatImages(){
    const context=archiveContext(ctx());let changed=false;
    for(const message of ctx().chat)for(const {record} of swipeImageRecords(message))for(const version of imageVersions(record))if(!version.deleted&&version.url)changed=rememberImage(settings.imageArchive,version.url,version.archive||record.archive||context,location.href)||changed;
    if(changed){invalidateGallery();save();}
}
async function confirmChatWritebacksSaved(applied,chatMeta){
    const c=ctx(),{chatFile,isGroup,avatar}=chatMeta;
    const needed=new Set(applied.map(item=>item.messageId).filter(Boolean));
    if(!needed.size)return;
    const found=new Map();
    const ttHandle=!isGroup&&avatar?.endsWith('.png')?bindingHost.tt()?.api?.chat?.open?.({kind:'character',characterId:avatar.slice(0,-4),fileName:chatFile}):null;
    if(ttHandle?.history?.tail&&ttHandle.history.before){
        let page=await ttHandle.history.tail({limit:20}),bytes=0;
        for(let batch=0;batch<100&&found.size<needed.size;batch++){
            if(!Array.isArray(page.messages))throw Error('宿主聊天分页格式无效');
            bytes+=new TextEncoder().encode(JSON.stringify(page.messages)).length;
            if(bytes>32*1024*1024)throw Error('聊天回读核验超过预算');
            for(const msg of page.messages){const id=imageMessageId(msg);if(id&&needed.has(id))found.set(id,msg);}
            if(!page.hasMoreBefore)break;
            page=await ttHandle.history.before(page,{limit:20});
        }
    }else if(!isGroup&&avatar&&isValidChatId(chatFile)){
        const response=await hostFetch('/api/chats/get',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({avatar_url:avatar,file_name:chatFile})});
        if(!response.ok)throw Error(`聊天回读核验失败（HTTP ${response.status}）`);
        await readBindingChatObjects(response,{find:msg=>{
            const id=imageMessageId(msg);
            if(id&&needed.has(id))found.set(id,msg);
            return found.size===needed.size;
        }});
    }else if(isGroup&&isValidChatId(chatFile)){
        const response=await hostFetch('/api/chats/group/get',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({id:chatFile})});
        if(!response.ok)throw Error(`群聊回读核验失败（HTTP ${response.status}）`);
        await readBindingChatObjects(response,{find:msg=>{
            const id=imageMessageId(msg);
            if(id&&needed.has(id))found.set(id,msg);
            return found.size===needed.size;
        }});
    }else{
        return;
    }
    for(const item of applied){
        const persisted=found.get(item.messageId);
        const rec=persisted&&readSwipeImage(persisted,item.swipe,item.slot);
        if(!persisted||!imageVersions(rec).some(v=>v.url===item.url))throw Error('聊天记录保存尚未落盘，已保留待同步记录');
    }
}
function flushPendingWritebacks(){
    const job=pendingWritebackTail.catch(()=>{}).then(async()=>{
        if(!ownsSettings())return;
        const chatKey=activeChatKey();
        if(!chatKey)return;
        const entries=pendingWritebacks.forChat(chatKey);
        if(!entries.length)return;
        const c=ctx(),chat=c.chat;
        if(!Array.isArray(chat)||!chat.length)return;
        const isGroup=c.groupId!=null&&String(c.groupId)!=='';
        const chatMeta={chatFile:String(c.getCurrentChatId?.()??''),isGroup,avatar:!isGroup?c.characters?.[c.characterId]?.avatar:null};
        const applied=[],staleIds=[];
        let written=0;
        for(const entry of entries){
            const matched=matchPendingTarget(chat,entry,{messagePattern,reasoningFormat});
            if(!matched){staleIds.push(entry.id);continue;}
            const {message,block}=matched;
            if(!imageMessageId(message)&&entry.messageId)message.ika_image_id=entry.messageId;
            const slot=blockSlot(block);
            const liveRecord=state(message,`${entry.swipe}:${slot}`);
            if(!imageVersions(liveRecord).some(v=>v.url===entry.url)){
                writeSwipeImage(message,entry.swipe,slot,appendImageVersion(liveRecord,{url:entry.url,created:entry.created,archive:entry.archive}));
                written++;
            }
            applied.push({id:entry.id,messageId:imageMessageId(message),swipe:entry.swipe,slot,url:entry.url});
        }
        if(staleIds.length)pendingWritebacks.removeIds(staleIds);
        if(!applied.length)return;
        if(written>0&&activeChatKey()===chatKey)renderAll();
        imageSaves++;
        try{
            const saved=await inStage('chat-save',()=>ctx().saveChat());
            if(saved===false)throw Error('聊天记录保存未完成，已保留待同步记录');
        }finally{imageSaves--;}
        await confirmChatWritebacksSaved(applied,chatMeta);
        pendingWritebacks.removeIds(applied.map(item=>item.id));
        notices.success(applied.length>1?`已自动同步 ${applied.length} 张后台生成的图片`:'已自动同步后台生成的图片','鱿鱿绘');
    });
    pendingWritebackTail=job;
    return job;
}
async function deleteImages(folder,names,{parent}={}) {
    if(folder)validateArchivePath(folder);
    const allowed=new Map((await listImages()).filter(item=>!folder||item.folder===folder).map(item=>[canonicalRef(item.url),item]));
    names=names.map(canonicalRef);
    if(!names.length)return;
    if(names.some(name=>!allowed.has(name)))throw new Error('清理列表已变化，请刷新后重试');
    const question=el('div');question.append(el('p',`删除 ${names.length} 张图片？`),el('p','永久删除后，聊天中引用的原图也将失效。'));
    const previews=el('div',undefined,'ika-history-grid');
    for(const name of names.slice(0,24)){const image=el('img');image.alt=name;bindImage(image,allowed.get(name).url,{lazy:true});previews.append(image);}
    if(names.length>24)question.append(el('p',`共 ${names.length} 张，下方预览前 24 张。`));
    question.append(previews);
    if(!await confirmSettings(question,'删除图片',{parent}))return false;
    const removed=[];let failure;
    for(const name of names) {
        try {await imageStorage.remove(allowed.get(name).url);removed.push(name);}
        catch(error){failure=error;break;}
    }
    const paths=removed.map(name=>allowed.get(name).url);let changed=false;
    if(paths.length)pendingWritebacks.removeByUrls(paths,canonicalRef);
    if(removed.length){
        const removedSet=new Set(removed);
        for(const key of Object.keys(settings.imageArchive)){
            let ref;try{ref=canonicalRef(key);}catch{continue;}
            if(removedSet.has(ref))delete settings.imageArchive[key];
        }
        invalidateGallery();save();
    }
    for(const message of ctx().chat)for(const {swipe,slot,record,owner} of swipeImageRecords(message)) {
        if(markImageVersionsDeleted(record,paths)){changed=true;writeSwipeImage(message,swipe,slot,record,owner);}
    }
    for(const p of settings.profiles){
        if(!p.preview?.url)continue;
        let previewRef;try{previewRef=canonicalRef(p.preview.url);}catch{continue;}
        if(removed.includes(previewRef)){delete p.preview;save();settingsHost?.dispatchEvent(new Event('ika-profile-previews'));}
    }
    if(changed)await ctx().saveChat();renderAll();
    if(removed.length)notices.success(`已清理 ${removed.length} 张图片`);
    if(failure)throw failure;
    return true;
}
async function openSettings(initialTab,initialPage) {
    if(!['resources','bindings','preferences'].includes(initialTab))initialTab=undefined;
    if(settingsPopup?.dlg?.isConnected||settingsHost?.isConnected){if(initialTab)settingsHost.dispatchEvent(new CustomEvent('ika-open-section',{detail:{section:initialTab}}));return;}
    let closeRequest=null,approved=false,shellDispose=()=>{},popupHost;
    const canClose=async()=>{if(approved)return true;if(confirmController.cancelPending())return false;if(!await panel.guardLeave())return false;approved=true;panel.dispose();return true;};
    const requestClose=()=>{if(closeRequest)return closeRequest;closeRequest=(async()=>{try{if(!await canClose())return false;if(popupHost?.completeAffirmative)await popupHost.completeAffirmative();else popupHost?.dlg.close();return true;}catch(error){approved=false;errorPopup(error);return false;}})().finally(()=>{closeRequest=null;});return closeRequest;};
    const panel=createSettingsPanel({overviewSummaries,overviewLifetime:summaryLifetime.signal,getManifest,initializeUiTheme,characterBindings,settings,save,persistSettings,initialTab,
        confirmCustomVibeOrigin:({generationOrigin,encodeOrigin})=>confirmSettings(`在线编码将使用同一个 API Key。生图站点：${generationOrigin}\n编码站点：${encodeOrigin}\n只有在你信任该编码站点时才继续保存。`,'确认跨站点 Vibe 编码',{confirmLabel:'确认并保存'}),
        migrationPreview,confirmAction:confirmSettings,
        cleanLegacyCopies:async items=>{const urls=items.filter(i=>i.source==='folder'&&!browserRef(i.url)).map(i=>i.url);if(urls.length&&await confirmSettings(`清理与当前范围内 ${urls.length} 张原图匹配的旧 JPG 导出副本？`,'清理旧 JPG 导出副本')){const count=await folderStorage.cleanLegacyCopies(urls);notices.info(`已清理 ${count} 个旧 JPG 副本`);}},
        theme:resolvedTheme,onTheme:applyTheme,onError:errorPopup,
        confirmDeleteProfiles:profiles=>{const question=el('div'),list=el('ul',undefined,'ika-delete-profile-list');question.append(el('p',`删除选中的 ${profiles.length} 个串？`));for(const profile of profiles)list.append(el('li',profile.name));question.append(list,el('p','只移除配置，保留已保存的例图文件和聊天图片。'));return confirmSettings(question,`删除 ${profiles.length} 个串`);},
        refreshProfilePreview:(profile,options)=>{
            if(!settings.enabled){notices.info('鱿鱿绘已关闭，请在设置中开启后再生成','鱿鱿绘');return;}
            return profilePreviews.refresh(profile,{...options,scope:{storage:storageSnapshot(),...generationOptions(settings)}});
        },getPreviewState:profile=>profilePreviews.state(profile),
        exportPromptFile,
        onChange:options=>{
            gen.autoSession=null;
            if(options?.enabledChanged){
                overviewSummaries.generation.invalidate();
                if(!settings.enabled)promptInjection.clear();
                else void promptInjection.reload().catch(()=>{});
            }
            refreshFloating();renderAll();
        },
        saveKey:input=>enqueueSecretWork(async()=>{
            const key=input.trim()||await directVault.get();
            if(!key)throw Error('请填写官方 NovelAI Key');
            const hash=await fingerprintKey(key);
            writingSecret++;
            try{await directVault.set(key);}finally{writingSecret--;}
            assertKeyUser();settings.keyHash=hash;overviewSummaries.generation.invalidate();
            await persistSettings({key:'official-credentials',select:s=>s.keyHash});
            notices.success('官方 NovelAI Key 已保存');
        }),
        saveCustomConnection:(values,{notify=true}={})=>enqueueSecretWork(async()=>{
            if(getCurrentUserHandle()!==directUser)throw Error('酒馆用户已切换，请刷新页面后重试');
            writingSecret++;
            try{await saveCustomConnection({settings,vault:customVault,...values,fingerprint:fingerprintKey,save});}finally{writingSecret--;}
            overviewSummaries.generation.invalidate();
            await persistSettings({key:'custom-connection',select:s=>({...connectionSnapshot(s),customSecretId:s.customSecretId||''})});
            if(notify)notices.success('自定义连接已保存');
        }),
        savePromptConfig,reloadPromptConfig,savePanelSettingsPatch,reinstallRegex:()=>installDefaults({manual:true}),readPromptParameters,savePromptParameters,listImages,deleteImages,saveCapture,queueStatus,openImage,downloadImages,bindImage,imageStorage,
        chooseFloatingIcon:selected=>showFloatingIconPicker({parent:settingsPopup?.dlg,selected}),
        checkUpdate:force=>updater.check(force),installUpdate:async()=>{await updater.install();versionSummary?.invalidate({forget:true});},refreshPage:()=>location.reload(),
        listVibes:()=>direct.list(),getVibePreview:(id,options)=>direct.preview(id,options),findVibeEncoding:input=>direct.findEncoding(input),getVibeSaveState:()=>direct.pending(),retryVibeSave:()=>direct.retry(),importVibeFiles,exportVibeFiles,
        directKeyStatus,
        readConnectionKey:()=>activeVault().get(),
        closeSettings:requestClose,
        encodeVibe:async body=>{
            const connection=connectionSnapshot(settings),keyHash=connection.keyHash,cloudQueue=settings.cloudQueue,url=settings.queueUrl,snapshot=structuredClone(body),valid=()=>{if(getCurrentUserHandle()!==directUser)throw Error('酒馆用户已切换，请刷新页面后重试');assertConnection(settings,connection);return true;};
            return enqueue(async()=>{
                const prepared=await prepareGeneration(()=>direct.prepareEncode(snapshot,{expectedKeyHash:keyHash,connection}),{canContinue:valid});
                if(prepared.cached)return prepared.value;
                const generate=async controls=>{await waitForGeneration({canContinue:valid});return sendPrepared(prepared,{...controls,canContinue:valid,timeoutMs:180000});};
                return cloudQueue?runWithQueue({url,keyHash,requestJSON:requestQueue,generationTimeoutMs:180000,generate,canContinue:valid}):generate();
            });
        },renameVibe:body=>direct.rename(body),
        deleteVibe:async id=>{if(!await confirmSettings('删除这个 Vibe？所有配置中的引用也会移除。','删除 Vibe'))return false;await direct.delete(id);for(const p of settings.profiles)p.vibes=(p.vibes||[]).filter(v=>v.id!==id);await persistSettings({key:'vibe-references',select:s=>s.profiles.map(p=>({id:p.id,vibes:p.vibes}))});return true;}});
    settingsHost=panel;
    try{await showPopup(panel,POPUP_TYPE.TEXT,'',{wide:true,okButton:'完成',onClosing:canClose,onOpen:popup=>{
        settingsPopup=popup;popupHost=popup;popup.dlg.classList.add('ika-settings-dialog');shellDispose=bindSettingsShell({panel,dialog:popup.dlg,requestClose});
        if(initialPage)showPanelPage(initialPage.content,{...initialPage.options,parent:popup.dlg}).finally(()=>{if(popup.completeAffirmative)popup.completeAffirmative();else popup.dlg.close();}).catch(errorPopup);
    }});}
    finally{shellDispose();panel.dispose();confirmController.cancelPending();settingsHost=null;settingsPopup=null;}
}
function mountMenu() {

    if(document.querySelector('.ika-menu'))return;
    const item=el('div',undefined,'list-group-item flex-container flexGap5');item.classList.add('ika-menu');item.id='ika-menu';item.setAttribute('role','button');item.tabIndex=0;
    const icon=el('span',undefined,'extensionsMenuExtensionButton');icon.setAttribute('aria-hidden','true');
    icon.append(fontAwesomeElement(defaultFontAwesomeIcon));
    item.append(icon,el('span','鱿鱿绘'));item.addEventListener('click',guard(openSettings));
    item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();guard(openSettings)();}});
    const menu=document.getElementById('extensionsMenu');if(menu)menu.append(item);
}
function refreshFloating(){
    floatingDispose();floatingDispose=createFloatingEntry({settings,save,uiTheme:accountUiTheme(settings),open:guard(openSettings),reroll:guard(()=>{
        if(!settings.enabled){notices.info('鱿鱿绘已关闭，请在设置中开启后再生成','鱿鱿绘');return;}
        if(gen.isStreamingCurrent()){notices.info('请等待本次回复输出完成');return;}
        const message=latestImageMessage(ctx().chat),tags=message?blocks(message):[];
        if(!tags.length){notices.info('最新楼层没有可生成的 tag');return;}
        for(const block of tags)generate(message,block);
    })});
}
async function autoLatest() {
    const session=gen.autoSession;
    if(!settings.enabled||!session?.enabled||session.chat!==currentChat())return;
    const message=latestImageMessage(ctx().chat);
    if(!message||!canAutoGenerate(ctx().chat,message,settings.mode,gen.chat===currentChat()))return;
    const eggEnabled=session.eggEnabled;
    const marker=eggEnabled?session.marker:'';
    const parsed=parseGenerationBody(message.mes,messagePattern(message),reasoningFormat(),marker);
    for(const {block,egg} of generationCandidates(parsed,{streaming:gen.chat===currentChat(),eggEnabled})) {
        const id=`${currentChat()}:${ctx().chat.indexOf(message)}:${identity(message,block)}`;
        if(!session.existing.has(`${ctx().chat.indexOf(message)}:${identity(message,block)}`)&&!attempted.has(id)&&!state(message,identity(message,block)))generate(message,block,{automatic:true,egg});
    }
}
function scanStream() {
    if(!settings.enabled||settings.mode!=='stream'||!gen.isStreamingCurrent())return;
    void autoLatest().catch(generationError);
}
function scheduleRender(automatic=false) {
    gen.autoScheduled ||= automatic;
    clearTimeout(gen.renderTimer);
    gen.renderTimer=setTimeout(()=>guard(()=>{const auto=gen.autoScheduled;gen.autoScheduled=false;renderAll();if(auto)return autoLatest();})(),80);
}
async function init() {
    const c=ctx(),signal=bootController.signal;
    function on(type,handler){
        if(signal.aborted)return;
        c.eventSource.on(type,handler);
        signal.addEventListener('abort',()=>c.eventSource.removeListener(type,handler),{once:true});
    }
    signal.addEventListener('abort',()=>{
        gen.clearTimers();chatObserver?.disconnect();chatRootObserver?.disconnect();
        bindingHost.dispose();bindingManagement.dispose();characterBindingStorage.dispose();
        floatingDispose();promptInjection.clear();imagePresentation.dispose();
        document.querySelector('.ika-menu')?.remove();
        for(const task of running)task.cancelled=true;
    },{once:true});
    // Read the account preference before other bootstrap writes snapshot host settings.
    try{await initializeUiTheme();}catch{/* The appearance page offers a retry. */}
    if(!ownsSettings())return;
    if(samplePromptMigrated||migratedImageFormat||generationOptionsMigrated||connectionMigrated||generationModeMigrated)save();
    let promptConfigValid=false;
    try{
        const candidate=initialPromptConfig(settings);
        if(candidate!==settings.promptConfig)await savePromptConfig(candidate,{inject:false});
        settings.startTag=candidate.capture.start;settings.endTag=candidate.capture.end;settings.pattern=delimiterPattern(settings.startTag,settings.endTag);promptConfigValid=true;promptConfigReady=true;
    }catch(error){errorPopup(error.stage?error:promptConfigError('upgrade',error));}
    if(!ownsSettings())return;
    mountMenu();refreshFloating();
    const reloadBindingContext=async()=>{characterBindings.invalidate();try{await promptInjection.reload();}catch(error){if(characterBindings.state()==='error')errorPopup(promptConfigError('binding-prepare',error));}};
    promptStarted=true;
    if(promptConfigValid)await reloadBindingContext();else promptInjection.clear();
    bindingHost.subscribe(async change=>{
        if(['CHAT_CHANGED','CHAT_LOADED','PERSONA_CHANGED'].includes(change.name))gen.bindingCapture=null;
        const current=characterBindings.identity();
        if(['CHAT_CHANGED','CHAT_LOADED','PERSONA_CHANGED','CHARACTER_RENAMED','CHARACTER_DUPLICATED','CHARACTER_DELETED'].includes(change.name)||current.owners.some(o=>o.type===change.type&&o.stableKey===change.locator))await reloadBindingContext();
    });
    if(c.eventTypes.SETTINGS_LOADED)on(c.eventTypes.SETTINGS_LOADED,summaryCurrent);
    window.addEventListener('focus',summaryCurrent,{signal});
    let cardCount=ctx().characters?.length;
    if(c.eventTypes.CHARACTER_PAGE_LOADED)on(c.eventTypes.CHARACTER_PAGE_LOADED,()=>{
        if(cardCount!==ctx().characters?.length){cardCount=ctx().characters?.length;overviewSummaries.bindings.invalidate();}
    });
    bindingManagement.subscribe(change=>{
        if(change.external || change.target?.type==='card' || change.name?.startsWith('CHARACTER_'))overviewSummaries.bindings.invalidate();
        const current=characterBindings.identity();if(change.external||(['saved','identity'].includes(change.kind)||change.kind==='initialized'&&!characterBindings.isLoading())&&current.owners.some(o=>o.type===change.target.type&&o.stableKey===change.target.locator))void reloadBindingContext();});
    bindingHost.bind();
    bindPromptInjection({source:{on},eventTypes:c.eventTypes,injection:promptInjection});
    on(c.eventTypes.GENERATION_AFTER_COMMANDS,()=>{if(gen.bindingCapture){try{gen.bindingCapture.bindings=structuredClone(characterBindings.rows());}catch{gen.bindingCapture.bindings=[];}}});


    document.addEventListener('click',event=>{
        for(const toggle of document.querySelectorAll('.ika-image-menu-toggle[aria-expanded=true]')){
            if(!toggle.parentElement.contains(event.target))toggle.setAttribute('aria-expanded','false');
        }
        if(event.target.closest?.('.ika-image-card>img,.ika-image-tools'))return;
        imageToolsEpoch++;
        document.querySelectorAll('.ika-image-card').forEach(card=>card._cancelGesture?.());
    },{signal});
    for(const name of ['CHAT_LOADED','MORE_MESSAGES_LOADED','USER_MESSAGE_RENDERED','MESSAGE_RECEIVED','CHARACTER_MESSAGE_RENDERED','MESSAGE_UPDATED','MESSAGE_SWIPED','MESSAGE_EDITED','MESSAGE_DELETED'])if(c.eventTypes[name])on(c.eventTypes[name],messageId=>{
        // Final rendering and swipe navigation must release any stale stream lock.
        if(name==='MESSAGE_SWIPED'||name==='CHARACTER_MESSAGE_RENDERED'&&Number(messageId)===ctx().chat.length-1){gen.endStream();}
        if(name==='CHARACTER_MESSAGE_RENDERED'&&Number(messageId)===ctx().chat.length-1){const session=gen.autoSession;void autoLatest().catch(generationError).finally(()=>{if(gen.autoSession===session&&!gen.chat)gen.autoSession=null;});}
        if(['MESSAGE_RECEIVED','CHARACTER_MESSAGE_RENDERED'].includes(name)&&gen.autoSession){const message=ctx().chat[Number(messageId)];if(message&&!message.is_user&&message===latestImageMessage(ctx().chat)){message.extra??={};const swipe=message.swipe_id??0,protocols=message.extra[captureField(message.extra,swipe)]??={};if(name==='MESSAGE_RECEIVED')protocols[swipe]=gen.autoSession.capture;else protocols[swipe]??=gen.autoSession.capture;}}
        if(['MESSAGE_UPDATED','MESSAGE_EDITED','MESSAGE_DELETED'].includes(name))for(const task of running)taskTarget(task,true);
        scheduleRender(false);
    });
    if(c.eventTypes.MESSAGE_SWIPE_DELETED)on(c.eventTypes.MESSAGE_SWIPE_DELETED,guard(async({messageId,swipeId})=>{
        const message=ctx().chat[messageId];if(!message)return;
        for(const task of running)if(liveMessage(task.message,task.messageId)===message&&task.swipe>=swipeId)task.cancelled=true;
        for(const field of snapshotFields)if(message[field]){
            const shifted={};
            for(const [key,ref] of Object.entries(message[field])){
                let parts;try{parts=JSON.parse(key);}catch{shifted[key]=ref;continue;}
                if(!Array.isArray(parts)){shifted[key]=ref;continue;}
                if(parts[0]===swipeId)continue;
                if(parts[0]>swipeId)parts[0]--;
                shifted[JSON.stringify(parts)]=ref;
            }
            message[field]=shifted;
        }
        for(const field of captureFields)if(message.extra?.[field]){message.extra[field]=Object.fromEntries(Object.entries(message.extra[field]).filter(([key])=>Number(key)!==swipeId).map(([key,value])=>[Number(key)>swipeId?Number(key)-1:key,value]));}
        removeSwipeImages(message,swipeId);await ctx().saveChat();scheduleRender(false);
    }));
    on(c.eventTypes.CHAT_CHANGED,()=>{
        attempted.clear();
        const activeChat=currentChat(),key=activeChatKey();
        for(const task of running)if(task.chat!==activeChat||(task.chatKey&&task.chatKey!==key))task.leftChat=true;
        gen.resetChat();scheduleRender(false);
        setTimeout(()=>{guard(indexChatImages)();guard(flushPendingWritebacks)();},0);
    });
    for(const name of ['CHAT_LOADED','MORE_MESSAGES_LOADED'])if(c.eventTypes[name])on(c.eventTypes[name],()=>setTimeout(()=>{guard(indexChatImages)();if(name==='CHAT_LOADED')guard(flushPendingWritebacks)();},0));
    on(c.eventTypes.GENERATION_STARTED,(type,options,dryRun)=>{
        // Quiet prompts and prompt previews do not render a chat reply and may
        // never emit GENERATION_ENDED. They must not hide the last floor's cards.
        if(dryRun||type==='quiet'||type==='impersonate')return;
        gen.streamActive=false;gen.protocolLocked=false;gen.chat=currentChat();
        const tail=latestImageMessage(ctx().chat);
        gen.bindingCapture={chat:currentChat(),tail:tail?{text:tail.mes,name:tail.name,swipe:tail.swipe_id??0,slots:new Set(blocks(tail).map(b=>snapshotSlot(tail.swipe_id??0,b)))}:null,existing:new WeakMap(ctx().chat.map(m=>[m,new Set(blocks(m).map(b=>snapshotSlot(m.swipe_id??0,b)))])),attempted:new WeakMap()};
        gen.autoSession={capture:{start:settings.startTag,end:settings.endTag},eggEnabled:settings.eggProfileEnabled&&(settings.promptConfig?.mode!=='builtin'||effectiveEnabled(settings.promptConfig,'egg')),chat:currentChat(),enabled:settings.enabled&&settings.mode!=='manual',marker:settings.eggProfileEnabled ? settings.promptConfig?.params?.eggMarker : '',existing:new Set(ctx().chat.flatMap((m,i)=>blocks(m).map(b=>`${i}:${identity(m,b)}`)))};
    });
    on(c.eventTypes.GENERATION_ENDED,()=>{const same=gen.endStream();renderAll();gen.bindingCapture=null;if(same)void autoLatest().catch(generationError);});
    if(c.eventTypes.GENERATION_STOPPED)on(c.eventTypes.GENERATION_STOPPED,()=>{const same=gen.endStream();captureBindingTags();gen.bindingCapture=null;scheduleRender(false);if(same&&settings.eggProfileEnabled)void autoLatest().catch(generationError);});
    on(c.eventTypes.STREAM_TOKEN_RECEIVED,()=>{
        if(gen.chat===currentChat())gen.streamActive=true;
        if(!gen.streamTimer)gen.streamTimer=setTimeout(()=>{gen.streamTimer=null;guard(()=>{scanStream();renderAll();})();},80);
    });
    for(const event of ['SECRET_WRITTEN','SECRET_DELETED','SECRET_ROTATED'])if(c.eventTypes[event])on(c.eventTypes[event],key=>{
        if(writingSecret>0)return;
        if(key===hostSecrets.SECRET_KEYS.NOVEL||key===customSecretSlot){settings[key===customSecretSlot?'customKeyHash':'keyHash']='';if(key===customSecretSlot)settings.customSecretId='';overviewSummaries.generation.invalidate();save();settingsHost?.dispatchEvent(new Event('ika-key-changed'));}
    });
    if(settings.enabled&&!settings.installed)await installDefaults();indexChatImages();await guard(flushPendingWritebacks)();renderAll();await autoLatest().catch(generationError);
    void cleanupDuplicateSecrets().catch(()=>{});



}
await init();
}
// Never return bootstrap to the extension activation hook or await it at module scope.
let bootstrapPromise;
jQuery(()=>{void (bootstrapPromise??=bootstrap()).catch(error=>{
    if(error?.status==='cancelled')return;
    toastr.error(redactErrorText(error?.message||'扩展启动未完成'),'鱿鱿绘',{escapeHtml:true});
});});
