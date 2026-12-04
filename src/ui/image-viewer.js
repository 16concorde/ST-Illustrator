import {uiNode as el} from './dom.js';
import {bindButtonPress} from './button-press.js';
import {bindImageZoom} from './interactions.js';
import {showPanelPage} from './panel-page.js';
import {browserRef} from '../images/image-storage.js';
import {imageArchiveLocation} from '../images/image-archives.js';
import {readGenerationMetadata,generationInfo} from '../images/image-metadata.js';

const LAYOUT_LABELS={
    model:'AI 选择',
    fallback:'缺失／无效标记回退',
    history:'历史画幅',
    manual:'单图指定',
    fixed:'固定尺寸',
};

const OMITTED_EXTRA_KEYS=new Set([
    'prompt','uc','negative_prompt','v4_prompt','v4_negative_prompt',
    'model','width','height','steps','scale','seed','sampler','noise_schedule','scheduler',
]);

export function createImageViewer({showPopup,textPopupType,bindImage,imageStorage,imageRecord,storedLocation,deleteImages,guard}){
    async function showImageParameters(item,image,parent){
        const box=el('section',undefined,'ika-image-parameters');
        const header=el('header',undefined,'ika-parameter-header');
        const copy=el('button','复制参数','ika-button');
        copy.type='button';
        copy.disabled=true;
        header.append(el('h3','图片参数'),copy);

        const status=el('p','正在读取原图…','ika-muted');
        const scroll=el('div',undefined,'ika-parameter-scroll');
        scroll.tabIndex=0;
        scroll.setAttribute('aria-label','图片参数内容');
        box.append(header,status,scroll);

        const popup=showPanelPage(box,{parent,kind:'parameters',closeLabel:'返回图片'});
        let complete;
        bindButtonPress(copy,async()=>{
            try{await navigator.clipboard.writeText(complete);status.textContent='已复制';}
            catch{status.textContent='复制失败，可长按或选中提示词复制';}
        });

        try{
            const stored=await imageStorage.getMetadata(item.url);
            let metadata=stored?.parsed;
            if(!metadata){
                try{metadata=await readGenerationMetadata(await imageStorage.getBlob(item.url));}
                catch(error){metadata={error:error.message};}
            }
            if(!box.isConnected)return;
            metadata.width??=image.naturalWidth;
            metadata.height??=image.naturalHeight;

            const info=generationInfo(metadata,stored?.record??imageRecord(item.url));
            const p=info.parameters;
            const grid=el('dl',undefined,'ika-parameter-grid');
            scroll.append(grid);

            const addValue=(key,label,data)=>{
                if(data===undefined||data===null)return;
                const row=el('div');
                const output=el('dd',typeof data==='boolean'?(data?'开启':'关闭'):String(data));
                output.dataset.field=key;
                row.append(el('dt',label),output);
                grid.append(row);
            };
            addValue('profile','配置',info.profileName);
            addValue('model','模型',info.model);
            if(info.width&&info.height)addValue('size','尺寸',`${info.width} × ${info.height}`);

            const layoutLabel=p.imageLayout?(LAYOUT_LABELS[p.imageLayout.source]??p.imageLayout.source):undefined;
            for(const [key,label,data] of [
                ['steps','步数',p.steps],
                ['scale','Guidance',p.scale],
                ['seed','种子',p.seed],
                ['sampler','采样器',p.sampler],
                ['schedule','噪声表',p.noise_schedule??p.scheduler],
                ['imageLayout','构图来源',layoutLabel],
                ['cfg_rescale','CFG Rescale',p.cfg_rescale],
                ['sm','SMEA',p.sm],
                ['sm_dyn','SMEA Dyn',p.sm_dyn],
            ])addValue(key,label,data);

            const addPrompt=(label,text,key)=>{
                const section=el('section'),pre=el('pre',text??'未记录');
                pre.dataset.field=key;
                section.append(el('h4',label),pre);
                scroll.append(section);
            };
            addPrompt('正面提示词',info.prompt,'prompt');
            addPrompt('负面提示词',info.negative,'negative');
            info.characters.forEach((character,index)=>{
                addPrompt(`角色 ${index+1} · 正面`,character.positive,`character-${index}-positive`);
                if(character.negative)addPrompt(`角色 ${index+1} · 负面`,character.negative,`character-${index}-negative`);
                if(character.centers)addPrompt(`角色 ${index+1} · 位置`,JSON.stringify(character.centers),`character-${index}-centers`);
            });
            if(info.source)addPrompt('模型来源',info.source,'source');

            const extra=el('details',undefined,'ika-parameter-extra');
            extra.append(el('summary','其他生成参数'));
            scroll.append(extra);
            extra.addEventListener('toggle',()=>{
                if(!extra.open||extra.querySelector('pre'))return;
                const rest=Object.fromEntries(Object.entries(p).filter(([key])=>!OMITTED_EXTRA_KEYS.has(key)));
                extra.append(el('pre',JSON.stringify({parameters:rest,metadata:info.metadata,record:stored?.record},null,2)));
            });

            complete=JSON.stringify({
                profileId:info.profileId,
                profileName:info.profileName,
                model:info.modelId||info.model,
                source:info.source,
                width:info.width,
                height:info.height,
                prompt:info.prompt,
                uc:info.negative,
                ...p,
            },null,2);
            copy.disabled=false;
            status.textContent=metadata.error
                ?'原图元数据读取失败，已显示现有生成记录'
                :!info.prompt&&!info.negative?'图片未包含可识别的提示词信息':'';
        }catch(error){
            status.textContent='原图读取失败：'+error.message;
        }finally{
            await popup;
        }
    }

    async function openImage(url,name,gallery,options={}){
        const view=el('div',undefined,'ika-image-viewer'),image=el('img');
        const items=gallery?.length?[...gallery]:[{url,name:name||decodeURIComponent(new URL(url,location.href).pathname.split('/').at(-1))}];
        let index=Math.max(0,items.findIndex(item=>options.selected?item===options.selected:item.url===url));
        let dispose=()=>{},close=()=>{},dialog,controlsVisible=false,deleting=false,regenerating=false;

        view.append(image);
        image.dataset.initialFocus='true';
        view.dataset.gallery=String(!!gallery);
        const setControls=visible=>{controlsVisible=visible;if(dialog)dialog.dataset.controlsVisible=String(visible);};

        const actions=el('nav',undefined,'ika-viewer-actions');
        const parameters=el('button','图片参数','ika-button');
        const remove=el('button','删除图片','ika-button ika-danger');
        const regenerate=el('button','重新生成','ika-button');
        actions.setAttribute('aria-label','图片操作');
        parameters.type=remove.type='button';
        actions.append(parameters,remove);
        view.append(actions);
        if(options.regenerate){regenerate.type='button';actions.prepend(regenerate);}

        const navigation=el('nav',undefined,'ika-gallery-navigation');
        navigation.setAttribute('aria-label',options.navigationLabel||'图库浏览');
        const previous=el('button','‹','ika-button'),next=el('button','›','ika-button'),position=el('span');
        previous.type=next.type='button';
        previous.setAttribute('aria-label','上一张');
        next.setAttribute('aria-label','下一张');
        position.setAttribute('aria-live','polite');
        navigation.append(previous,position,next);
        if(gallery?.length>1)view.append(navigation);

        const change=step=>{
            const target=index+step;
            if(deleting||regenerating||target<0||target>=items.length)return;
            index=target;
            paint();
        };
        const updateButtons=()=>{
            const busy=deleting||regenerating;
            parameters.disabled=regenerate.disabled=busy;
            regenerate.textContent=regenerating?'生成中…':'重新生成';
            previous.disabled=busy||index===0;
            next.disabled=busy||index===items.length-1;
            navigation.hidden=items.length<2;
            try{
                if(!browserRef(items[index].url))imageArchiveLocation(items[index].url,location.href);
                remove.disabled=busy;
            }catch{remove.disabled=true;}
        };
        const paint=()=>{
            dispose();
            image.alt=items[index].name||'图片预览';
            bindImage(image,items[index].url);
            position.textContent=`${index+1} / ${items.length}`;
            updateButtons();
            dispose=bindImageZoom(view,image,{
                onTap:()=>setControls(!controlsVisible),
                onPrevious:()=>change(-1),
                onNext:()=>change(1),
            });
        };

        bindButtonPress(previous,()=>change(-1));
        bindButtonPress(next,()=>change(1));
        paint();
        bindButtonPress(parameters,guard(()=>{if(!deleting&&!regenerating)return showImageParameters(items[index],image,dialog);}));
        bindButtonPress(regenerate,guard(async()=>{
            if(deleting||regenerating||!options.regenerate)return;
            regenerating=true;
            updateButtons();
            try{await options.regenerate(items[index]);}
            finally{regenerating=false;if(view.isConnected)paint();}
        }));
        bindButtonPress(remove,guard(async()=>{
            if(deleting||regenerating)return;
            deleting=true;
            updateButtons();
            try{
                const item=items[index],file=await storedLocation(item.url);
                if(!await deleteImages(file.folder,[item.url],{parent:dialog}))return;
                if(!view.isConnected)return;
                items.splice(items.indexOf(item),1);
                if(!items.length){close();return;}
                index=Math.min(index,items.length-1);
                paint();
            }finally{
                deleting=false;
                if(view.isConnected)updateButtons();
            }
        }));
        view.addEventListener('keydown',event=>{if(event.key==='Tab')setControls(true);});
        try{
            await showPopup(view,textPopupType,'',{wide:true,onOpen:popup=>{
                dialog=popup.dlg;
                dialog.classList.add('ika-image-viewer-dialog');
                setControls(false);
                const closeButton=dialog.querySelector('.ika-page-controls button');
                if(closeButton)closeButton.textContent='×';
                close=()=>{if(popup.completeAffirmative)popup.completeAffirmative();else popup.dlg.close();};
            }});
        }finally{
            dispose();
        }
    }

    return {openImage,showImageParameters};
}
