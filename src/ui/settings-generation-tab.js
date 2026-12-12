import {uiNode as node} from './dom.js';
import {fontAwesomeElement} from './fontawesome-icons.js';
import {validateQueueURL} from '../queue/cloud-queue.js';

export function renderGenerationTab({
    body,root,settings,panelSession,save,onChange,render,safe,
    section,field,fieldHint,action,
    epoch,getRenderEpoch,
    chooseFloatingIcon,readConnectionKey,directKeyStatus,
    saveKey,saveCustomConnection,confirmCustomVibeOrigin,queueStatus,
    setPageFlush,setPageDispose,
}){
    const layout=node('div',undefined,'ika-generation-layout');
    const preferences=node('div',undefined,'ika-generation-column');
    const account=node('div',undefined,'ika-generation-column');
    layout.append(preferences,account);
    body.append(layout);

    const interaction=section(preferences,'操作');
    field(interaction,'重新生图',String(settings.rerollClicks===3?3:2),v=>{settings.rerollClicks=Number(v);save();onChange();},{segmented:true,options:[['2','双击'],['3','三击']]});
    field(interaction,'悬浮入口',settings.floatingEntry?'floating':'menu',v=>{
        settings.floatingEntry=v==='floating';
        floatingRerollRow.hidden=floatingOptions.hidden=!settings.floatingEntry;
        save();onChange();
    },{segmented:true,options:[['menu','关闭'],['floating','开启']]});

    const floatingOptions=node('div',undefined,'ika-floating-options');
    floatingOptions.hidden=!settings.floatingEntry;
    interaction.append(floatingOptions);
    const iconType=field(floatingOptions,'悬浮图标',settings.floatingIconType,v=>{settings.floatingIconType=v;paintIcon();save();onChange();},{segmented:true,options:[['default','默认图标'],['fontawesome','Font Awesome']]});
    const iconChoice=node('div',undefined,'ika-floating-icon-choice');
    const iconPreview=node('span',undefined,'ika-floating-icon-preview');
    floatingOptions.append(iconChoice);
    iconChoice.append(iconPreview);
    const paintIcon=()=>{
        iconType.value=settings.floatingIconType;
        iconChoice.hidden=settings.floatingIconType!=='fontawesome';
        iconPreview.replaceChildren(fontAwesomeElement(settings.floatingIcon),node('span',settings.floatingIcon.name.slice(3)));
    };
    action(iconChoice,'选择图标',async()=>{
        const selected=await chooseFloatingIcon(settings.floatingIcon);
        if(selected===undefined)return;
        if(selected===null)settings.floatingIconType='default';
        else{settings.floatingIcon=selected;settings.floatingIconType='fontawesome';}
        paintIcon();save();onChange();
    });
    paintIcon();

    const floatingRerollRow=node('label',undefined,'ika-switch-row'),floatingRerollCheck=node('input');
    floatingRerollRow.hidden=!settings.floatingEntry;
    floatingRerollCheck.type='checkbox';
    floatingRerollCheck.checked=!!settings.floatingReroll;
    floatingRerollCheck.onchange=()=>{settings.floatingReroll=floatingRerollCheck.checked;save();onChange();};
    floatingRerollRow.append(node('span','双击悬浮球生成最新一层所有图片'),floatingRerollCheck);
    interaction.append(floatingRerollRow);

    const quiet=node('label',undefined,'ika-switch-row'),quietCheck=node('input');
    quietCheck.type='checkbox';
    quietCheck.checked=!!settings.hideNonErrorNotifications;
    quietCheck.onchange=()=>{settings.hideNonErrorNotifications=quietCheck.checked;save();};
    quiet.append(node('span','隐藏非报错通知'),quietCheck);
    interaction.append(quiet);

    const main=section(preferences,'生成方式');
    field(main,'生成模式',settings.mode,v=>{settings.mode=v;save();onChange(true);render();},{segmented:true,options:[['manual','手动'],['auto','回复后'],['stream','流式']]});
    const retry=node('label',undefined,'ika-switch-row'),retryCheck=node('input');
    retryCheck.type='checkbox';
    retryCheck.checked=!!settings.autoRetryEnabled;
    retryCheck.onchange=()=>{settings.autoRetryEnabled=retryCheck.checked;save();};
    retry.append(node('span','遇到限流自动重试'),retryCheck);
    main.append(retry);
    fieldHint(retryCheck,'仅 HTTP 429 限流允许重试，最多 3 次；其他错误不自动重试。');

    const connection=section(account,'连接 NovelAI');
    const custom=settings.naiConnection==='custom';
    let keyRevision=0,revealRevision=0,showingSaved=false,saving=null;

    field(connection,'连接方式',custom?'custom':'official',async value=>{
        if(settings.naiConnection===value)return;
        await saving;
        await panelSession.flush();
        settings.naiConnection=value;
        settings.connectionRevision=(settings.connectionRevision||0)+1;
        save();
        await panelSession.flush();
        render();
    },{long:true,options:[['official','官方 NovelAI'],['custom','自定义 NovelAI 兼容接口']]});

    let generationURL,generationURLMode,encodeURL,encodeURLMode;
    if(custom){
        connection.append(node('p','适用于 NovelAI 原生兼容接口。可填写基础地址或完整生图端点。模型、Vibe、额度及调用频率以站点说明为准。使用公益站时，建议关闭自动生图和自动重试，少量提交任务，并按站方要求控制节奏。','ika-muted'));
        generationURL=field(connection,'自定义 API 地址',settings.customGenerationURL,()=>{},{long:true});
        generationURL.placeholder='https://example.com/v1 或完整端点';
        generationURLMode=field(connection,'生图 URL 处理',settings.customGenerationURLMode||'auto',()=>{},{long:true,options:[['auto','自动补全 NovelAI 路径（推荐）'],['exact','原样使用所填地址（高级）']]});
    }

    const emptyHint=custom?'输入 API Key':'输入 pst-••••';
    const key=field(connection,'API Key','',()=>{},{type:'password',long:true});
    key.autocomplete='new-password';
    key.placeholder=emptyHint;

    if(custom){
        encodeURLMode=field(connection,'Vibe 在线编码地址',settings.customEncodeURLMode||'derived',()=>{},{long:true,options:[['derived','跟随生图地址自动推导（推荐）'],['manual','自定义 URL 或追加路径'],['disabled','禁用在线编码']]});
        encodeURL=field(connection,'Vibe 自定义 URL 或追加路径',settings.customEncodeURL,()=>{},{long:true});
        encodeURL.placeholder='完整 URL、/站点根路径或相对追加路径';
        const updateEndpointPreview=()=>{encodeURL.closest('.ika-field').hidden=encodeURLMode.value!=='manual';};
        generationURL.addEventListener('input',updateEndpointPreview);
        generationURLMode.addEventListener('change',updateEndpointPreview);
        encodeURLMode.addEventListener('change',updateEndpointPreview);
        encodeURL.addEventListener('input',updateEndpointPreview);
        updateEndpointPreview();
    }

    const keyBox=node('span',undefined,'ika-key-input');
    key.before(keyBox);
    keyBox.append(key);
    const eye=node('button',undefined,'ika-key-eye');
    eye.type='button';
    keyBox.append(eye);
    const keyState=node('p','检查中…','ika-muted');
    keyState.setAttribute('role','status');
    connection.append(keyState);

    function showKey(visible){
        key.type=visible?'text':'password';
        eye.setAttribute('aria-label',visible?'隐藏 API Key':'显示 API Key');
        eye.setAttribute('aria-pressed',String(visible));
        const icon=node('i',undefined,visible?'fa-solid fa-eye-slash':'fa-solid fa-eye');
        icon.setAttribute('aria-hidden','true');
        eye.replaceChildren(icon);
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
            if(revision!==revealRevision||!key.isConnected||epoch!==getRenderEpoch())return;
            if(!value){keyState.hidden=false;keyState.textContent='没有可显示的 Key。若酒馆限制读取，请在当前设备填写并保存。';return;}
            key.value=value;showingSaved=true;
        }
        showKey(true);
    });

    const updateKeyState=async()=>{
        const revision=++keyRevision,status=await directKeyStatus();
        if(epoch!==getRenderEpoch()||revision!==keyRevision)return;
        key.placeholder=status.keyLength?'•'.repeat(status.keyLength):emptyHint;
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
        if(custom)await saveCustomConnection({
            input,
            generationURL:generationURL.value,
            encodeURL:encodeURL.value,
            generationURLMode:generationURLMode.value,
            encodeURLMode:encodeURLMode.value,
            confirmCrossOrigin:confirmCustomVibeOrigin,
        });
        else await saveKey(input);
        key.value='';showingSaved=false;showKey(false);
        panelSession.refresh();
        await updateKeyState();
    };
    action(connection,'保存',async()=>{
        revealRevision++;connection.inert=true;
        try{saving=saveConnection();await saving;}
        finally{saving=null;connection.inert=false;}
    },{primary:true});
    setPageFlush(async()=>{await saving;});
    setPageDispose(()=>{revealRevision++;key.value='';showKey(false);});

    const queue=section(account,'共享 Key 排队');
    account.insertBefore(queue,connection);
    const queueToggle=node('label',undefined,'ika-switch-row'),queueCheck=node('input');
    queueCheck.type='checkbox';
    queueCheck.checked=settings.cloudQueue;
    queueCheck.onchange=()=>{settings.cloudQueue=queueCheck.checked;save();};
    queueToggle.append(node('span','启用云端排队'),queueCheck);
    queue.append(queueToggle);
    fieldHint(queueCheck,'仅协调使用同一队列服务地址的生图请求。官网、其他插件或不同队列的请求不受保护，仍可能发生占线。');
    field(queue,'队列服务地址',settings.queueUrl,v=>{settings.queueUrl=v.trim();save();},{long:true}).placeholder='https://miao-image-queue.savlu329.workers.dev';
    const queueDocs=node('a','自行部署云队列服务');
    queueDocs.href='https://github.com/16concorde/Meow-Text-to-Image/blob/main/docs/QUEUE.md#cloudflare-workers-部署';
    queueDocs.target='_blank';
    queueDocs.rel='noopener noreferrer';
    queue.append(queueDocs);
    const status=node('p','尚未测试队列连接','ika-muted');
    queue.append(status);
    action(queue,'测试连接',async()=>{
        try{validateQueueURL(settings.queueUrl);await queueStatus();status.textContent='队列连接正常';}
        catch(error){status.textContent='队列连接失败';throw error;}
    });
}
