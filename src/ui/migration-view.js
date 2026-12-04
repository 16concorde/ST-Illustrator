import {migrationSources} from '../profiles/migration-sources.js';

export function createMigrationView({preview,confirm,refreshSettings}){
    const element=document.createElement('section');
    element.className='ika-section';
    let source=null,page='sources',data=null,epoch=0,saving=null;
    const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
    function button(label,run,parent=element){
        const b=node('button',label);b.type='button';b.className='ika-button';
        b.onclick=()=>Promise.resolve().then(run).catch(error=>{element.append(node('p',error.message));});parent.append(b);return b;
    }
    async function load(){
        const token=++epoch;page='source';data=null;element.replaceChildren(node('h3',migrationSources[source]));
        const status=node('p','正在比对画师串和 Vibe…');status.setAttribute('role','status');element.append(status);
        try{const result=await preview(source);if(token!==epoch)return;data=result;
            details();
        }catch(error){
            if(token!==epoch)return;
            status.textContent=error?.message?`读取失败：${error.message}`:'读取失败，请重试';
            button('重新比对',load);button('返回',sources);
        }
    }
    function details(){
        page='details';element.replaceChildren(node('h3','迁移画师串和 Vibe'));
        const form=node('fieldset','');
        form.className='ika-migrate-form';
        form.setAttribute('aria-label','迁移条目');
        for(const issue of data.issues)element.append(node('p',issue));
        element.append(form);
        const groups=[];
        const allEntries=[];
        const addTags=(parent,values)=>{
            const tags=node('div','');tags.className='ika-migrate-tags';
            for(const value of values)tags.append(node('span',value));
            parent.append(tags);
        };
        function profilePreview(container,row){
            const p=row.value;
            const model=p.model.replace('nai-diffusion-','V').replace('4-5','4.5').replace('-full',' Full').replace('-curated',' Curated');
            addTags(container,[model,p.sampler,p.scheduler,p.width+'×'+p.height,'步数 '+p.steps,'CFG '+p.scale,'种子 '+p.seed]);
            for(const [label,parts] of [['正面提示词',[p.positive,p.positiveSuffix]],['负面提示词',[p.negative]]]){
                const block=node('div','');block.className='ika-migrate-prompt';
                const text=parts.filter(Boolean).map(part=>part.replace(/\\r\\n|\\n/g,'\n').trim()).filter(Boolean).join('\n');
                block.append(node('strong',label),node('p',text||'无'));container.append(block);
            }
            if(row.note)container.append(node('p',row.note));
            if(row.previewDiff)container.append(node('p','例图引用不同，源例图保留原位。'));
            if(row.differences.length)container.append(node('p','同名配置不同的字段：'+row.differences.join('、')));
            if(row.dependencies.length)container.append(node('p','需勾选 Vibe：'+row.dependencies.map(id=>data.vibes.find(v=>v.id===id)?.data.name).join('、')));
        }
        function vibePreview(container,row){
            if(row.data.thumbnail){
                const img=document.createElement('img');img.alt=row.data.name;img.src=row.data.thumbnail;container.append(img);
            }
            for(const variant of row.variants)addTags(container,[variant.model,'信息提取度 '+variant.info]);
            const strengths=row.members.map(m=>(m.group?m.group+' · ':'')+'第 '+(m.order+1)+' 项 · 参考强度 '+m.strength);
            for(const {value} of data.profiles){
                for(const binding of value.vibes.filter(v=>v.id===row.data.id))strengths.push(value.name+' · 参考强度 '+(binding.strength??0.6));
            }
            addTags(container,strengths.length?strengths:['参考强度未指定']);
            if(row.conflict)container.append(node('p','提取度相同但编码不同，迁移后将保留两个变体。'));
        }
        function group(title,rows,key,renderPreview){
            const section=node('section',''),heading=node('header',''),actions=node('div',''),grid=node('div','');
            actions.className='ika-migrate-actions';grid.className='ika-migrate-grid';
            heading.append(node('h4',title+' ('+rows.length+')'),actions);section.append(heading,grid);form.append(section);
            const entries=[];
            const select=button('全选',()=>{for(const e of entries)e.input.checked=true;sync();},actions);
            const invert=button('反选',()=>{for(const e of entries)e.input.checked=!e.input.checked;sync();},actions);
            groups.push({entries,select,invert});
            for(const row of rows){
                const card=node('article',''),head=node('header',''),label=node('label',''),input=document.createElement('input');
                card.className='ika-migrate-card';input.type='checkbox';input.disabled=!row.changed;
                const name=(row.value??row.data).name;
                const text=node('strong',name);text.title=name;label.append(input,text);head.append(label);
                const content=node('div','');content.hidden=true;content.className='ika-migrate-preview';
                content.id='ika-migrate-'+key+'-'+grid.childElementCount;
                const toggle=button('预览',()=>{
                    if(!content.childElementCount)renderPreview(content,row);
                    content.hidden=!content.hidden;toggle.textContent=content.hidden?'预览':'收起';
                    toggle.setAttribute('aria-expanded',String(!content.hidden));
                },head);
                toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',content.id);
                card.append(head);
                if(!row.changed)card.append(node('small',row.existing?'已有配置 · '+row.existing:'已有 Vibe'));
                card.append(content);grid.append(card);
                if(row.changed){
                    const entry={input,id:key==='profiles'?row.index:row.id,key};entries.push(entry);allEntries.push(entry);
                    input.onchange=sync;
                }
            }
            if(!rows.length)grid.append(node('small','暂无可显示的条目'));
        }
        group('画师串配置',data.profiles,'profiles',profilePreview);
        group('Vibe 预设',data.vibes,'vibes',vibePreview);
        const actions=node('div','');actions.className='ika-migrate-actions';form.append(actions);
        button('返回',sources,actions);
        const all=button('全选',()=>{
            const checked=!allEntries.every(e=>e.input.checked);
            for(const e of allEntries)e.input.checked=checked;
            sync();
        },actions);
        function sync(){
            for(const {entries,select,invert} of groups){
                select.disabled=entries.every(e=>e.input.checked);invert.disabled=!entries.length;
            }
            all.disabled=!allEntries.length;
            all.textContent=allEntries.length&&allEntries.every(e=>e.input.checked)?'取消全选':'全选';
            apply.disabled=!allEntries.some(e=>e.input.checked);
        }
        const apply=button('确认迁移所选项',async()=>{
            if(saving)return;
            const choice={profiles:[],vibes:[]};
            for(const {input,id,key} of allEntries)if(input.checked)choice[key].push(id);
            form.disabled=true;
            saving=(async()=>{if(!await confirm('复制所选配置 '+choice.profiles.length+' 项和 Vibe '+choice.vibes.length+' 项？','确认数据迁移',{confirmLabel:'确认迁移'}))return;
                const result=await data.commit(choice);refreshSettings();await load();element.prepend(node('p','已保存配置 '+result.profiles+' 项、Vibe '+result.vibes+' 项。'));
            })();
            try{await saving;}finally{saving=null;form.disabled=false;sync();}
        },actions);
        sync();
    }
    function sources(){
        epoch++;source=null;page='sources';data=null;element.replaceChildren();
        for(const [id,label] of Object.entries(migrationSources))button(label,()=>{source=id;return load();});
    }
    sources();
    return {element,settled:()=>saving,dispose(){epoch++;data=null;},back(){
        if(saving)return true;
        if(page!=='sources'){sources();return true;}return false;
    }};
}
