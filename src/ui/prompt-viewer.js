import {uiNode as el} from './dom.js';

const TRANSLATION_PROVIDERS=[['google','Google 翻译'],['bing','Microsoft 翻译']];

export function createPromptViewer({showPopup,textPopupType,translatePrompt}){
    return async function showPrompt(prompt,vibes=[],profileName='',pending=false,vibeEnabled=true,onEdit,selectionNote=''){
        const view=el('section',undefined,'ika-prompt-view');
        const original=el('pre',prompt);
        view.append(el('h3','绘图提示词'),original);
        let popup;

        const metadata=el('div',undefined,'ika-prompt-metadata');
        if(selectionNote){
            metadata.append(el('span',selectionNote),el('span','Vibe 随实际选中的配置确定'));
        }else{
            const vibeLabel=pending&&!vibeEnabled?'已关闭':vibes.length?vibes.map(v=>v.name||v.id).join('、'):pending?'未选择':'未使用';
            metadata.append(
                el('span',(pending?'当前配置：':'配置：')+(profileName||'未记录')),
                el('span',(pending?'Vibe 候选：':'Vibe：')+vibeLabel),
            );
        }
        view.append(metadata);

        const actions=el('div',undefined,'ika-translation-actions'),buttons=new Map();
        const note=el('p','','ika-muted');
        note.setAttribute('role','status');
        note.hidden=true;
        const fallback=el('a','在 Google 翻译中打开');
        fallback.href='https://translate.google.com/?'+new URLSearchParams({sl:'auto',tl:'zh-CN',text:prompt,op:'translate'});
        fallback.target='_blank';
        fallback.rel='noopener noreferrer';
        fallback.hidden=true;
        const translated=el('pre');
        translated.hidden=true;
        translated.setAttribute('aria-live','polite');

        const runTranslation=async provider=>{
            const button=buttons.get(provider);
            if(button.disabled)return;
            for(const item of buttons.values())item.disabled=true;
            button.textContent='翻译中…';
            note.textContent='';
            note.hidden=fallback.hidden=translated.hidden=true;
            let failed=false;
            try{
                const result=await translatePrompt(prompt,(index,total)=>{
                    button.textContent=total>1?`翻译中 ${index}/${total}`:'翻译中…';
                },{provider});
                translated.textContent=result;
                translated.hidden=false;
                note.textContent=TRANSLATION_PROVIDERS.find(([name])=>name===provider)[1];
                note.hidden=false;
            }catch(error){
                failed=true;
                note.textContent=['TimeoutError','AbortError'].includes(error.name)
                    ?'翻译超时，请重试'
                    :error instanceof TypeError?'翻译连接失败，请重试':String(error.message||error);
                note.hidden=false;
                fallback.hidden=provider!=='google';
            }finally{
                for(const [name,label] of TRANSLATION_PROVIDERS){
                    const item=buttons.get(name);
                    item.disabled=false;
                    item.textContent=failed&&name===provider?'重试 '+label:label;
                }
            }
        };

        for(const [provider,label] of TRANSLATION_PROVIDERS){
            const button=el('button',label,'ika-button');
            button.type='button';
            button.dataset.translationProvider=provider;
            button.onclick=()=>runTranslation(provider);
            buttons.set(provider,button);
            actions.append(button);
        }

        if(onEdit){
            const edit=el('button','编辑提示词','ika-button');
            const editor=el('div',undefined,'ika-tag-editor');
            const input=el('textarea');
            const controls=el('div',undefined,'ika-actions');
            const commit=el('button','保存并生成新图','ika-button');
            const cancel=el('button','取消编辑','ika-button');
            const error=el('p','','ika-muted');
            edit.type=commit.type=cancel.type='button';
            input.value=prompt;
            input.setAttribute('aria-label','编辑本次 tag 提示词');
            error.setAttribute('role','alert');
            editor.hidden=true;
            controls.append(commit,cancel);
            editor.append(input,controls,error);
            view.append(edit,editor);
            edit.onclick=()=>{editor.hidden=false;original.hidden=edit.hidden=actions.hidden=true;input.focus({preventScroll:true});};
            cancel.onclick=()=>{editor.hidden=true;original.hidden=edit.hidden=actions.hidden=false;error.textContent='';};
            commit.onclick=async()=>{
                if(commit.disabled)return;
                commit.disabled=cancel.disabled=true;
                error.textContent='';
                try{
                    await onEdit(input.value);
                    if(popup?.completeAffirmative)popup.completeAffirmative();
                    else popup?.dlg.close();
                }catch(cause){
                    error.textContent=String(cause.message||cause);
                }finally{
                    commit.disabled=cancel.disabled=false;
                }
            };
        }

        view.append(actions,note,fallback,translated);
        await showPopup(view,textPopupType,'',{
            wide:true,
            onOpen:value=>{popup=value;popup.dlg.classList.add('ika-content-dialog','ika-prompt-dialog');},
        });
    };
}
