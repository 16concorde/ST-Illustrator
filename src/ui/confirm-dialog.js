import {uiNode as el} from './dom.js';
import {setThemeSize} from './theme-names.js';
import {bindButtonPress} from './button-press.js';

export function createConfirmController({isTT,showPopup,confirmPopupType,getSettingsHost,getUiTheme}){
    let pendingConfirm=null;

    async function confirm(question,title='确认删除',{parent,confirmLabel='删除',danger}={}){
        if(pendingConfirm)return false;
        const isDanger=danger??/删除|清理|移除|重置/.test(confirmLabel+title);
        const tone=isDanger?'danger':'primary';
        if(!isTT()){
            const content=el('div',undefined,'ika-confirm-popup-body'),owner=parent?.closest('[data-ika-ui-theme]');
            content.dataset.ikaUiTheme=owner?.dataset.ikaUiTheme||getUiTheme();
            content.dataset.confirmTone=tone;
            const bodyScroll=el('div',undefined,'ika-confirm-popup-scroll');
            if(typeof question==='string')bodyScroll.append(el('p',question));
            else bodyScroll.append(question);
            content.append(el('h3',title),bodyScroll);
            const pending=showPopup(content,confirmPopupType,'',{okButton:confirmLabel,cancelButton:'取消'});
            pendingConfirm=()=>{};
            try{return (await pending)===1;}
            finally{pendingConfirm=null;}
        }

        const settingsHost=getSettingsHost();
        const settingsDialog=parent||settingsHost?.closest('dialog'),standalone=!settingsDialog;
        const dialog=settingsDialog||el('div',undefined,'ika-confirm-dialog');
        const body=standalone?el('div',undefined,'popup-body'):dialog.querySelector('.popup-body')||dialog;
        const content=standalone?el('div',undefined,'popup-content'):dialog.querySelector('.popup-content');
        const scrollPositions=[...content.querySelectorAll('[data-scroll-key]')].map(element=>[element,element.scrollTop,element.scrollLeft]);
        const restoreScroll=()=>{
            for(const [element,top,left] of scrollPositions){
                if(element.isConnected){element.scrollTop=top;element.scrollLeft=left;}
            }
        };
        if(standalone){
            dialog.dataset.ikaUiTheme=getUiTheme();
            body.append(content);
            dialog.append(body);
            document.body.append(dialog);
        }

        const viewport=window.visualViewport;
        const fitConfirm=()=>{
            if(!standalone)return;
            for(const [name,value] of Object.entries({
                left:viewport?.offsetLeft||0,
                top:viewport?.offsetTop||0,
                width:viewport?.width||innerWidth,
                height:viewport?.height||innerHeight,
            }))setThemeSize(dialog,'confirm-'+name,value+'px');
        };
        fitConfirm();
        if(standalone){
            viewport?.addEventListener('resize',fitConfirm);
            viewport?.addEventListener('scroll',fitConfirm);
            window.addEventListener('resize',fitConfirm);
        }

        const layer=el('div',undefined,'ika-confirmation-layer');
        const card=el('section',undefined,'popup ika-confirmation-card');
        card.dataset.confirmTone=tone;
        card.setAttribute('role','alertdialog');
        card.setAttribute('aria-modal','true');
        const heading=el('h3',title);
        heading.id='ika-confirmation-title';
        card.setAttribute('aria-labelledby',heading.id);
        card.append(heading);

        const message=el('div',undefined,'ika-confirmation-message');
        message.id='ika-confirmation-message';
        if(typeof question==='string')message.textContent=question;
        else message.append(question);
        card.setAttribute('aria-describedby',message.id);
        card.append(message);

        const actions=el('div',undefined,'ika-confirmation-actions');
        const cancel=el('button','取消','ika-button');
        const accept=el('button',confirmLabel,isDanger?'ika-button ika-danger':'ika-button ika-primary');
        cancel.type=accept.type='button';
        cancel.dataset.action='cancel';
        accept.dataset.action='confirm';
        actions.append(cancel,accept);
        card.append(actions);
        layer.append(card);

        const previousFocus=document.activeElement,wasInert=content.inert;
        content.inert=true;
        dialog.dataset.miaoConfirming=dialog.dataset.ikaConfirming='true';
        body.append(layer);

        return new Promise((resolve,reject)=>{
            let done=false;
            const finish=(result,error)=>{
                if(done)return;
                done=true;
                pendingConfirm=null;
                dialog.removeEventListener('keydown',onKey,true);
                dialog.removeEventListener('cancel',onCancel,true);
                dialog.removeEventListener('close',onClose);
                layer.remove();
                content.inert=wasInert;
                delete dialog.dataset.ikaConfirming;
                delete dialog.dataset.miaoConfirming;
                if(standalone)dialog.remove();
                viewport?.removeEventListener('resize',fitConfirm);
                viewport?.removeEventListener('scroll',fitConfirm);
                window.removeEventListener('resize',fitConfirm);
                const focus=previousFocus?.isConnected&&!previousFocus.disabled
                    ?previousFocus
                    :getSettingsHost()?.querySelector('.ika-drawer-close');
                focus?.focus({preventScroll:true});
                restoreScroll();
                if(error)reject(error);else resolve(result);
            };
            const onKey=event=>{
                if(!['Escape','Tab','Enter',' '].includes(event.key))return;
                if(event.key===' '&&event.target.matches?.('input[type="checkbox"]'))return;
                event.preventDefault();
                event.stopImmediatePropagation();
                if(event.key==='Escape')finish(false);
                else if(event.key==='Tab'){
                    const controls=[...message.querySelectorAll('input[type="checkbox"]:enabled'),cancel,accept];
                    const index=controls.indexOf(document.activeElement);
                    controls[(index+(event.shiftKey?-1:1)+controls.length)%controls.length].focus();
                }else if(document.activeElement===cancel||document.activeElement===accept){
                    finish(document.activeElement===accept);
                }
            };
            const onCancel=event=>{event.preventDefault();event.stopImmediatePropagation();finish(false);};
            const onClose=()=>finish(false);
            pendingConfirm=finish;
            bindButtonPress(cancel,()=>finish(false));
            bindButtonPress(accept,()=>finish(true));
            dialog.addEventListener('keydown',onKey,true);
            dialog.addEventListener('cancel',onCancel,true);
            dialog.addEventListener('close',onClose);
            cancel.focus({preventScroll:true});
            restoreScroll();
        });
    }

    return {
        confirm,
        isPending:()=>Boolean(pendingConfirm),
        cancelPending(){
            if(!pendingConfirm)return false;
            pendingConfirm(false);
            return true;
        },
    };
}
