import {uiNode as node} from './dom.js';
import {bindButtonPress} from './button-press.js';
import {browseArchive} from '../images/image-archives.js';
import {showArchivePicker} from './archive-picker.js';
import {pageGalleryItems,compareImagesNewest} from '../core/core.js';

export function renderImagesTab({
    body,root,settings,save,section,field,action,safe,onError,confirmAction,
    epoch,getRenderEpoch,setCommitPage,
    imageStorage,listImages,deleteImages,openImage,downloadImages,bindImage,cleanLegacyCopies,
}){
    const galleryPair=node('div',undefined,'ika-section-pair');
    body.append(galleryPair);
    const storage=section(galleryPair,'存储');
    field(storage,'新图片存储格式',settings.storageFormat==='jpg'?'jpg':'png',async value=>{settings.storageFormat=value;await save();},{segmented:true,options:[['png','PNG'],['jpg','JPG']]});
    const location=imageStorage.location();
    const storageHint=node('p','推荐将图片储存到本地文件夹中，如本地存储空间紧张时，才推荐将图片储存在浏览器中。');
    storageHint.hidden=location!=='browser';
    field(storage,'当前设备的存储位置',location,async value=>{await imageStorage.setLocation(value);storageHint.hidden=value!=='browser';},{segmented:true,options:[['folder','本地'],['browser','浏览器']]});
    storage.append(storageHint);
    setCommitPage(async()=>{});

    const cleanup=section(galleryPair,'历史图片');
    let selection=[],allImages=[],folderEpoch=0,resetGalleryHeight=false;
    const folders=node('nav',undefined,'ika-folder-browser');
    folders.setAttribute('aria-label','图片文件夹');

    const selected=new Set(),selectedImages=new Set();
    let images=[],page=0,multiSelect=false,downloading=false,drawRevision=0;

    const paintFolders=()=>{
        folders.replaceChildren();
        const view=browseArchive(allImages,selection);
        images=view.items;
        const enter=path=>{selection=path;page=0;resetGalleryHeight=true;selected.clear();selectedImages.clear();paintFolders();draw();};
        const picker=(label,value,kind,items)=>{
            const trigger=node('button',label+'：'+value+' ▾','ika-button');
            trigger.type='button';
            folders.append(trigger);
            bindButtonPress(trigger,safe(async()=>{
                trigger.setAttribute('aria-expanded','true');
                try{
                    await showArchivePicker({
                        parent:root.closest('dialog'),
                        title:label==='角色'?'选择角色分类':'选择聊天',
                        items,
                        selected:selection,
                        onSelect:path=>{enter(path);root.querySelector('[data-archive-picker='+kind+']')?.focus({preventScroll:true});},
                    });
                }finally{trigger.setAttribute('aria-expanded','false');}
            }));
            trigger.classList.add('ika-archive-trigger');
            trigger.dataset.archivePicker=kind;
            trigger.setAttribute('aria-haspopup','dialog');
            trigger.setAttribute('aria-expanded','false');
        };
        picker('角色',view.crumbs[0]?.label||'全部图片','cards',[{label:'全部图片',path:[],count:allImages.length},...browseArchive(allImages).children]);
        if(selection.length&&!selection[0].startsWith('@')){
            const card=browseArchive(allImages,selection.slice(0,1));
            picker('聊天',view.crumbs[1]?.label||'全部聊天','chats',[{label:'全部聊天',path:selection.slice(0,1),count:card.items.length},...card.children]);
        }
    };
    cleanup.append(folders);

    const controls=node('div',undefined,'ika-actions ika-gallery-tools');
    cleanup.append(controls);
    const imageControls=node('div',undefined,'ika-history-selection');
    cleanup.append(imageControls);
    const selectionCount=node('span','已选 0 张','ika-muted');
    imageControls.append(selectionCount);

    const removeSelected=node('button','删除选中图片','ika-button');
    removeSelected.type='button';removeSelected.disabled=true;
    imageControls.append(removeSelected);
    bindButtonPress(removeSelected,safe(async()=>{
        if(removeSelected.disabled)return;
        removeSelected.disabled=true;
        try{if(await deleteImages(null,[...selectedImages]))await refresh();}
        finally{updateSelection();}
    }));

    const downloadSelected=node('button','下载选中图片','ika-button');
    downloadSelected.type='button';downloadSelected.disabled=true;
    imageControls.insertBefore(downloadSelected,removeSelected);
    downloadSelected.onclick=safe(async()=>{
        if(downloading)return;
        downloading=true;downloadSelected.textContent='正在下载…';updateSelection();
        try{await downloadImages(images.filter(image=>selectedImages.has(image.url)));}
        finally{downloading=false;downloadSelected.textContent='下载选中图片';updateSelection();}
    });
    action(imageControls,'取消选择',()=>{multiSelect=false;selectedImages.clear();selected.clear();draw();},{flush:false});

    const updateSelection=()=>{
        imageControls.hidden=!multiSelect;
        multiButton.hidden=multiSelect;
        selectionCount.textContent=`已选 ${selectedImages.size} 张`;
        removeSelected.disabled=!selectedImages.size;
        downloadSelected.disabled=downloading||!selectedImages.size;
    };

    const list=node('div',undefined,'ika-history-list');
    list.setAttribute('aria-live','polite');
    body.append(list);

    const gridColumns=()=>{
        if(matchMedia('(max-width:680px)').matches)return 3;
        const width=list.clientWidth||body.clientWidth;
        return width>0?Math.max(1,Math.floor((width+8)/(112+8))):4;
    };

    const draw=()=>{
        const top=body.scrollTop,height=resetGalleryHeight?0:list.getBoundingClientRect().height;
        const revision=++drawRevision,fragment=document.createDocumentFragment();
        list.style.minHeight=(resetGalleryHeight?0:Math.max(parseFloat(list.style.minHeight)||0,height))+'px';
        resetGalleryHeight=false;
        updateSelection();
        cleanDates.hidden=!multiSelect;
        const counts=new Map();
        for(const image of images)counts.set(image.day,(counts.get(image.day)||0)+1);
        const paged=pageGalleryItems(images,page,gridColumns());
        page=paged.page;
        if(!images.length)fragment.append(node('p','暂无图片','ika-muted'));

        for(const day of [...new Set(paged.items.map(i=>i.day))]){
            const group=node('section',undefined,'ika-date-group');
            const row=node('div',undefined,'ika-date-row'),label=node('label'),check=node('input');
            check.type='checkbox';check.hidden=!multiSelect;check.checked=selected.has(day);
            check.onchange=()=>check.checked?selected.add(day):selected.delete(day);
            label.append(check,node('span',day),node('small',`共 ${counts.get(day)} 张`));
            row.append(label);
            action(row,'清理',async()=>{if(await deleteImages(null,images.filter(i=>i.day===day).map(i=>i.url)))await refresh();},{press:true});
            group.append(row);

            const gallery=node('div',undefined,'ika-history-grid');
            for(const image of paged.items.filter(i=>i.day===day)){
                const tile=node('article',undefined,'ika-history-tile');
                tile.dataset.selected=String(selectedImages.has(image.url));
                const link=node('a');
                link.setAttribute('role','button');link.tabIndex=0;
                const toggleImage=()=>{
                    if(selectedImages.has(image.url))selectedImages.delete(image.url);
                    else selectedImages.add(image.url);
                    checkbox.checked=selectedImages.has(image.url);
                    tile.dataset.selected=String(checkbox.checked);
                    updateSelection();
                };
                bindButtonPress(link,safe(async()=>{
                    if(multiSelect)return toggleImage();
                    const scroller=root.querySelector('.ika-panel-body'),savedTop=scroller.scrollTop;
                    await openImage(image.url,image.name,images);
                    if(root.isConnected){await refresh();scroller.scrollTop=savedTop;}
                }));
                link.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();link.click();}});
                const thumb=node('img');
                thumb.alt=image.name;bindImage(thumb,image.url,{lazy:true,thumbnail:true});thumb.draggable=false;
                link.title=multiSelect?'选择图片':'放大查看';
                link.append(thumb);
                const caption=node('small'),inBrowser=image.source==='browser';
                const sourceIcon=node('i',undefined,inBrowser?'fa-solid fa-window-maximize':'fa-solid fa-folder');
                sourceIcon.title=inBrowser?'浏览器':'本地';
                sourceIcon.setAttribute('role','img');
                sourceIcon.setAttribute('aria-label',sourceIcon.title);
                caption.append(sourceIcon,' · '+image.name.split('.').pop().toUpperCase());
                tile.append(link,caption);

                const pick=node('label',undefined,'ika-history-pick'),checkbox=node('input');
                pick.hidden=!multiSelect;checkbox.type='checkbox';checkbox.checked=selectedImages.has(image.url);
                checkbox.setAttribute('aria-label','选择图片 '+image.name);
                checkbox.onchange=()=>{
                    if(checkbox.checked)selectedImages.add(image.url);
                    else selectedImages.delete(image.url);
                    tile.dataset.selected=String(checkbox.checked);
                    updateSelection();
                };
                pick.append(checkbox);
                tile.append(pick);
                gallery.append(tile);
            }
            group.append(gallery);
            fragment.append(group);
        }

        const pager=node('nav',undefined,'ika-pager');
        pager.setAttribute('aria-label','图片分页');
        action(pager,'上一页',()=>{page--;draw();}).disabled=page===0;
        const position=node('span',`${page+1} / ${paged.pages} · ${images.length} 张`);
        position.setAttribute('aria-live','polite');
        pager.append(position);
        action(pager,'下一页',()=>{page++;draw();}).disabled=page+1===paged.pages;
        fragment.append(pager);
        list.replaceChildren(fragment);
        body.scrollTop=top;
        requestAnimationFrame(()=>{if(revision===drawRevision&&list.isConnected)body.scrollTop=top;});
    };

    const refresh=async(options)=>{
        const currentFolder=++folderEpoch;
        list.setAttribute('aria-busy','true');
        selected.clear();selectedImages.clear();updateSelection();
        try{
            const nextImages=await listImages(options);
            if(currentFolder!==folderEpoch||epoch!==getRenderEpoch()||!list.isConnected)return false;
            allImages=[...nextImages].sort(compareImagesNewest);
            while(selection.length&&!browseArchive(allImages,selection).items.length)selection.pop();
            paintFolders();draw();
            list.removeAttribute('aria-busy');
            return true;
        }catch(error){
            if(currentFolder!==folderEpoch||epoch!==getRenderEpoch()||!list.isConnected)return false;
            list.removeAttribute('aria-busy');
            onError(error);
            return false;
        }
    };

    const multiButton=action(controls,'多选',()=>{multiSelect=true;draw();});
    action(controls,'刷新列表',()=>refresh({force:true}));
    if(imageStorage.thumbnailCache){
        let running=false,cancel=false;
        const result=node('small','','ika-muted');
        result.setAttribute('role','status');
        const generate=action(controls,'生成缩略图',async()=>{
            if(running){cancel=true;return;}
            const source=imageStorage.location(),sourceName=source==='browser'?'浏览器':'本地';
            const refs=images.filter(i=>i.source===source).map(i=>i.url);
            const question=node('div'),stats=node('p','正在读取缓存统计…');
            question.append(node('p','储存位置：'+sourceName),stats,node('p','当前筛选范围有 '+refs.length+' 张图片，默认只补建缺失的缩略图。'),node('p','不支持 WebP 导出的浏览器（如 Safari），缩略图将以 JPG 格式储存。','ika-muted'));
            const option=node('label'),rebuild=node('input');
            rebuild.type='checkbox';
            option.append(rebuild,' 同时重新生成已有缩略图');
            question.append(option);
            imageStorage.thumbnailCache.stats(source).then(({count,webp,jpg,bytes})=>{
                const size=bytes===null?'':'，'+(bytes/1024).toFixed(1)+' KiB';
                stats.textContent='此位置共有 '+count+' 个缩略图（WebP '+webp+'，JPG '+jpg+'）'+size;
            }).catch(()=>{stats.textContent='缓存统计暂不可用';});
            if(!await confirmAction(question,'生成缩略图',{parent:controls.closest('dialog'),confirmLabel:'生成'}))return;
            running=true;cancel=false;generate.disabled=false;
            generate.textContent='取消剩余任务';
            try{
                await imageStorage.thumbnailCache.manage({
                    source,refs,
                    mode:rebuild.checked?'rebuild':'fill',
                    cancelled:()=>cancel||!generate.isConnected,
                    progress:({total,done,failed})=>{result.textContent='已处理 '+(done+failed)+' / '+total+'，成功 '+done+'，失败 '+failed;},
                });
                if(cancel)result.textContent+='（已取消）';
            }finally{running=false;generate.textContent='生成缩略图';}
        },{flush:false});
        cleanup.append(result);
    }
    action(controls,'清理旧 JPG 导出副本',()=>cleanLegacyCopies(images),{press:true});
    const cleanDates=action(controls,'清理选中日期',async()=>{
        if(!selected.size)throw new Error('请先勾选需要清理的日期');
        if(await deleteImages(null,images.filter(i=>selected.has(i.day)).map(i=>i.url)))await refresh();
    },{press:true});
    void refresh();
}
