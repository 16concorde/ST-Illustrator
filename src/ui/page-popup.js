import {setThemeSize} from './theme-names.js';
import {bindButtonPress} from './button-press.js';
import {pushBackHandler} from './back-stack.js';
import {trapFocusTab} from './focus-trap.js';
const activeViewers=new WeakMap();

// TT content viewers use a page layer, avoiding the host's native modal lifecycle.
export function showPagePopup(content,{parent,uiTheme,onOpen,onClosing,fillParent=false,closeLabel='完成'}={}){
    const doc=content.ownerDocument;
    // A second viewer replaces the first before capturing inert/scroll state.
    // Otherwise out-of-order closes can leave the entire page inert on TT.
    const scope=parent||doc;activeViewers.get(scope)?.();
    const win=doc.defaultView,previous=doc.activeElement;
    const make=(tag,cls)=>{const element=doc.createElement(tag);element.className=cls;return element;};
    const settings=content.matches('.ika-settings');
    const layer=make('div','ika-page-overlay'),card=make(settings?'dialog':'section',settings?'popup ika-page-popup ika-settings-dialog':'popup ika-page-popup ika-content-dialog');
    const appearance=parent?.closest('[data-ika-ui-theme]')?.dataset.ikaUiTheme||content.dataset.ikaUiTheme||uiTheme;
    if(appearance)card.dataset.ikaUiTheme=appearance;
    if(settings)card.setAttribute('open','');
    card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label',settings?'鱿鱿绘':content.querySelector('h3')?.textContent||'图片预览');card.tabIndex=-1;
    const body=make('div','popup-content'),controls=make('div','ika-page-controls'),close=make('button','ika-button');
    close.type='button';close.textContent=fillParent?'×':closeLabel;close.setAttribute('aria-label',closeLabel==='取消'?'取消选择':'关闭预览');controls.append(close);body.append(content);
    if(settings){const wrapper=make('div','popup-body');wrapper.append(body);card.append(wrapper);}else card.append(body,controls);layer.append(card);
    const mount=parent?.querySelector('.popup-body')||parent||doc.body,nested=mount!==doc.body;
    layer.dataset.nested=String(nested);
    // Keep Enter in a nested chooser/viewer from accepting the host settings dialog.
    if(nested)card.addEventListener('keydown',event=>event.stopPropagation());
    if(fillParent&&nested)layer.dataset.fillPanel='true';
    const blocked=nested?[...mount.children]:[...doc.body.children],inert=blocked.filter(element=>element.id!=='toast-container').map(element=>[element,element.inert]);
    for(const [element] of inert)element.inert=true;
    const visibility=fillParent&&nested?blocked.map(element=>[element,element.style.visibility]):[];
    for(const [element] of visibility)element.style.visibility='hidden';
    const overflow=doc.body.style.overflow;if(!nested)doc.body.style.overflow='hidden';
    mount.append(layer);
    const viewport=win.visualViewport;
    const fit=()=>{if(nested)return;for(const [name,value] of Object.entries({left:viewport?.offsetLeft||0,top:viewport?.offsetTop||0,width:viewport?.width||win.innerWidth,height:viewport?.height||win.innerHeight}))setThemeSize(layer,'page-'+name,value+'px');};
    fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);win.addEventListener('resize',fit);
    return new Promise((resolve,reject)=>{
        let done=false,closing=false,popBack=()=>{};
        const requestClose=()=>{if(done||closing)return;if(typeof onClosing!=='function'){finish();return;}closing=true;return Promise.resolve(onClosing()).then(allowed=>{if(allowed!==false)finish();}).finally(()=>{closing=false;});};
        const safeClose=()=>{void requestClose()?.catch(()=>{});};
        // Hardware back closes this viewer first; leave the host bridge intact afterward.
        const back=()=>{if(done||!layer.isConnected)return false;if(card.querySelector('.ika-confirmation-layer'))card.dispatchEvent(new win.Event('cancel',{cancelable:true}));else if(!settings||!content.querySelector('.ika-character-bindings')?.back?.())safeClose();return true;};
        const finish=error=>{
            if(done)return;done=true;observer.disconnect();doc.removeEventListener('keydown',key,true);parent?.removeEventListener('close',parentClosed);
            card.dispatchEvent(new win.Event('close'));
            activeViewers.delete(scope);
            viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);win.removeEventListener('resize',fit);
            popBack();
            const toasts=card.querySelector('#toast-container');if(toasts)doc.body.append(toasts);
            layer.removeEventListener('pointerdown',backdropStart);layer.removeEventListener('pointerup',backdropEnd);layer.remove();for(const [element,value] of visibility)element.style.visibility=value;for(const [element,value] of inert)element.inert=value;if(!nested)doc.body.style.overflow=overflow;
            if(previous?.isConnected&&!previous.closest('[inert]'))previous.focus({preventScroll:true});
            if(error)reject(error);else resolve(1);
        };
        const parentClosed=()=>finish();
        let backdropDown=false;const backdropStart=event=>{backdropDown=event.target===layer;},backdropEnd=event=>{const close=backdropDown&&event.target===layer;backdropDown=false;if(close&&!card.querySelector('.ika-prompt-editor,.ika-confirmation-layer,.ika-binding-confirm')&&!activeViewers.has(card))safeClose();};layer.addEventListener('pointerdown',backdropStart);layer.addEventListener('pointerup',backdropEnd);
        const key=event=>{
            if(card.dataset.panelPage)return;
            if(activeViewers.has(card))return;
            if(card.querySelector('.ika-prompt-editor,.ika-confirmation-layer,.ika-binding-confirm'))return;
            if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();if(!settings||!content.querySelector('.ika-character-bindings')?.back?.())safeClose();}
            else trapFocusTab(event,card,{doc,boundary:card});
        };
        const observer=new win.MutationObserver(()=>{if(!layer.isConnected)finish();});observer.observe(doc.body,{childList:true,subtree:true});
        activeViewers.set(scope,()=>finish());
        popBack=pushBackHandler(win,back);
        doc.addEventListener('keydown',key,true);parent?.addEventListener('close',parentClosed);bindButtonPress(close,safeClose);
        try{onOpen?.({dlg:card,completeAffirmative:()=>requestClose()});(settings?content.querySelector('.ika-drawer-close'):content.querySelector('[data-initial-focus]')||close)?.focus({preventScroll:true});}catch(error){finish(error);}
    });
}
