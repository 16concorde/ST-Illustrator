import {uiNode as n} from './dom.js';
import {setThemeSize} from './theme-names.js';
import {aiLayoutEnabled,imageLayoutInstruction} from '../prompts/image-layout.js';
import {treeById} from '../prompts/tree-defaults.js';
import {defaultSlots,effectiveEnabled,treeText,withTreeText} from '../prompts/tree-settings.js';
import {createPromptAutosave} from './prompt-autosave.js';
import {pushBackHandler} from './back-stack.js';
import {trapFocusTab} from './focus-trap.js';

export function openPromptEditor({parent,settings,key,label,save,onSaved=()=>{}}){
    if(treeById[key]?.editable===false)throw Error('固定任务不可编辑');if(parent.querySelector('.ika-prompt-editor'))return;
    const defaults=defaultSlots(settings.promptConfig,key),opened=Object.fromEntries(Object.keys(defaults).map(slot=>[slot,treeText(settings.promptConfig,key,slot)]));let confirmed={...opened},finished=false;
    const layer=n('div',undefined,'ika-prompt-editor'),card=n('section',undefined,'ika-prompt-editor-card'),fields=n('div',undefined,'ika-prompt-editor-fields'),status=n('p','','ika-muted'),actions=n('div',undefined,'ika-actions'),inputs={};status.setAttribute('role','status');card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label','编辑 · '+label);
    const autosave=createPromptAutosave({onError:error=>{if(!finished)status.textContent=error.message;},run:async()=>{const values=Object.fromEntries(Object.entries(inputs).map(([slot,input])=>[slot,input.value]));if(JSON.stringify(values)===JSON.stringify(confirmed))return;await save(withTreeText(settings.promptConfig,key,values));confirmed=values;if(!finished){status.textContent='';onSaved();}}});
    for(const [slot,value] of Object.entries(opened)){const wrap=n('label',undefined,'ika-prompt-editor-field'),input=n('textarea');input.value=value;input.setAttribute('aria-label',({prefix:'开头',body:'正文',suffix:'结尾'})[slot]);input.spellcheck=false;input.wrap='soft';input.addEventListener('input',autosave.schedule);input.addEventListener('compositionstart',autosave.compositionStart);input.addEventListener('compositionend',autosave.compositionEnd);wrap.append(n('span',input.getAttribute('aria-label')),input);fields.append(wrap);inputs[slot]=input;}
    if(key==='output.format'&&aiLayoutEnabled(settings)){const preview=n('pre',imageLayoutInstruction(settings.promptConfig.capture,settings.promptConfig.preset,effectiveEnabled(settings.promptConfig,'egg')),'ika-task-preview');fields.append(n('h4','AI 横竖构图协议'),preview);}
    const previous=document.activeElement,blocked=[...parent.children].map(el=>[el,el.inert]);for(const [el] of blocked)el.inert=true;
    let popBack=()=>{};
    const finish=()=>{if(finished)return;finished=true;autosave.dispose();observer.disconnect();document.removeEventListener('keydown',keys,true);parent.removeEventListener('cancel',cancel,true);parent.removeEventListener('close',finish);viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);window.removeEventListener('resize',fit);popBack();layer.remove();for(const [el,inert] of blocked)el.inert=inert;previous?.isConnected&&previous.focus({preventScroll:true});};
    const close=async()=>{if(finished)return;try{await autosave.flush();finish();}catch(error){if(!finished)status.textContent=error.message;}};
    const button=(label,run)=>{const b=n('button',label,'ika-button');b.type='button';b.onclick=()=>{if(b.disabled)return;b.disabled=true;void Promise.resolve().then(run).catch(error=>{if(!finished)status.textContent=error.message;}).finally(()=>{b.disabled=false;});};actions.append(b);};
    const replace=values=>{for(const [slot,input] of Object.entries(inputs))input.value=values[slot];autosave.schedule();return autosave.flush();};
    button('恢复默认',()=>replace(defaults));button('恢复打开时内容',()=>replace(opened));button('重试保存',autosave.retry);button('完成',close);
    card.append(n('h3','编辑 · '+label),n('p','有效修改会自动保存；完成或返回时等待保存确认。','ika-muted'),fields,status,actions);layer.append(card);parent.append(layer);
    card.addEventListener('keydown',event=>{if(event.key==='Enter')event.stopPropagation();});
    const cancel=event=>{event.preventDefault();event.stopImmediatePropagation();void close();},keys=event=>{if(event.key==='Escape')cancel(event);else trapFocusTab(event,card,{selector:'button:not(:disabled),textarea:not(:disabled)'});};
    const viewport=window.visualViewport,fit=()=>setThemeSize(layer,'editor-height',Math.max(180,(viewport?.height||innerHeight)-Math.max(0,parent.getBoundingClientRect().top-(viewport?.offsetTop||0))-16)+'px');fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);window.addEventListener('resize',fit);
    const observer=new MutationObserver(()=>{if(!layer.isConnected)finish();});observer.observe(parent,{childList:true});if(parent.parentNode)observer.observe(parent.parentNode,{childList:true});
    popBack=pushBackHandler(window,()=>{if(finished||!layer.isConnected)return false;void close();return true;});
    parent.addEventListener('cancel',cancel,true);parent.addEventListener('close',finish);document.addEventListener('keydown',keys,true);layer.flush=autosave.flush;Object.values(inputs)[0]?.focus();return {element:layer,flush:autosave.flush};
}
