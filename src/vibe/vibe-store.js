import {bytesBase64} from '../platform/byte-encoding.js';
import {jsonEqual} from '../platform/settings-save.js';
import {randomId,sha256} from '../platform/browser-crypto.js';
import {hostFetch} from '../platform/host-fetch.js';
import {checkedFetch} from '../platform/request-errors.js';
import {importVibeData,vibeSummary,vibeModelKeys,stripImage} from './vibe.js';
import {prepareVibePreview} from './vibe-image.js';

export function createVibeStore({settings,save,getHeaders,fetchImpl=fetch,persist=async()=>save(),preparePreview=prepareVibePreview}){
    settings.vibeLibrary??=[];
    let importing=false,pendingIndex=false;
    const pendingWrites=new Map(),previewReady=new Set(),previewPending=new Map();

    const filename=id=>{
        if(!/^[a-f0-9-]{36}$/i.test(id||''))throw Error('无效 Vibe ID');
        return `ika-vibe-${id}.json`;
    };
    const filePath=id=>'/user/files/'+filename(id);
    const st=async(endpoint,body)=>checkedFetch(
        'vibe-file',
        '/api/files/'+endpoint,
        {method:'POST',headers:getHeaders(),body:JSON.stringify(body)},
        {fetchImpl:(url,options)=>hostFetch(url,options,{fetchImpl})},
    );

    const read=async id=>{
        if(!settings.vibeLibrary.some(item=>item.id===id))throw Error('Vibe 已从列表删除');
        const response=await checkedFetch('vibe-file',filePath(id),{cache:'no-store'},{fetchImpl});
        const item=await response.json();
        if(item.id!==id)throw Error('Vibe 文件标识不匹配');
        return item;
    };

    const write=async(item,{base,retry=false}={})=>{
        pendingWrites.set(item.id,{item:structuredClone(item),base});
        let matches=false;
        if(retry||base){
            const response=await fetchImpl(filePath(item.id),{cache:'no-store'});
            if(!response.ok&&(base||response.status!==404))throw Error('目标 Vibe 状态无法确认');
            if(response.ok){
                const remote=await response.json();
                matches=jsonEqual(remote,item);
                if((base&&!jsonEqual(remote,base)||retry&&!base)&&!matches)throw Error('Vibe 文件已变化，未覆盖其他页面内容');
            }
        }
        if(!matches){
            const data=bytesBase64(new TextEncoder().encode(JSON.stringify(item)));
            const result=await (await st('upload',{name:filename(item.id),data})).json();
            if('/'+String(result.path).replace(/^\//,'')!==filePath(item.id))throw Error('酒馆返回了意外的 Vibe 文件路径');
        }
        const response=await checkedFetch('vibe-file',filePath(item.id),{cache:'no-store'},{fetchImpl});
        if(!jsonEqual(await response.json(),item))throw Error('Vibe 文件写入尚未读回确认，请查证保存');
        const previous=structuredClone(settings.vibeLibrary);
        const summary=vibeSummary(item),index=settings.vibeLibrary.findIndex(v=>v.id===item.id);
        if(index<0)settings.vibeLibrary.push(summary);else settings.vibeLibrary[index]=summary;
        try{await persist();pendingIndex=false;}
        catch(error){settings.vibeLibrary=previous;pendingIndex=true;throw error;}
        pendingWrites.delete(item.id);
        return summary;
    };

    const findEncodingItem=async({image,model,information})=>{
        const raw=stripImage(image),fingerprint=await sha256(raw),modelKey=vibeModelKeys[model];
        if(!modelKey||!Number.isFinite(+information)||+information<0||+information>1)throw Error('请选择 V4/V4.5 模型和 0～1 的信息提取量');
        for(const summary of [...settings.vibeLibrary]){
            if(summary.hasImage===false)continue;
            if(Array.isArray(summary.variants)&&!summary.variants.some(v=>v.model===modelKey&&v.information===+information))continue;
            const item=await read(summary.id);
            if(item.image&&await sha256(stripImage(item.image))===fingerprint&&Object.values(item.encodings?.[modelKey]||{}).some(v=>v.params?.information_extracted===+information&&v.encoding))return item;
        }
        return null;
    };

    return {
        read,
        write,
        readMigrationVibe:read,
        findEncodingItem,
        preparePreview,
        hasPending:()=>pendingWrites.size>0||pendingIndex,
        pending:()=>pendingWrites.size+(pendingIndex?1:0),
        async stageMigrationVibe(item,base){
            const path=filePath(item.id);
            const before=await fetchImpl(path,{cache:'no-store'});
            if(before.ok){
                const actual=await before.json();
                if(jsonEqual(actual,item))return;
                if(!base||!jsonEqual(actual,base))throw Error('目标 Vibe 已变化，请重新比对');
            }else if(before.status!==404||base)throw Error('目标 Vibe 状态无法确认');
            const data=bytesBase64(new TextEncoder().encode(JSON.stringify(item)));
            const result=await (await st('upload',{name:filename(item.id),data})).json();
            if('/'+String(result.path).replace(/^\//,'')!==path)throw Error('目标 Vibe 写入路径异常');
            const verified=await fetchImpl(path,{cache:'no-store'});
            if(!verified.ok||!jsonEqual(await verified.json(),item))throw Error('目标 Vibe 写入未确认，请重新比对');
        },
        async list(){return structuredClone(settings.vibeLibrary);},
        async findEncoding(input){const item=await findEncodingItem(input);return item?vibeSummary(item):null;},
        async retry(){
            for(const operation of [...pendingWrites.values()])await write(operation.item,{base:operation.base,retry:true});
            await persist();
            pendingIndex=false;
            return structuredClone(settings.vibeLibrary);
        },
        async preview(id,{fresh=false}={}){
            if(fresh)previewReady.delete(id);
            if(previewReady.has(id))return structuredClone(settings.vibeLibrary.find(item=>item.id===id));
            if(previewPending.has(id))return previewPending.get(id);
            const job=(async()=>{
                const item=await read(id),prepared=await preparePreview(item);
                const summary=prepared.thumbnail!==item.thumbnail?await write(prepared,{base:item}):{...vibeSummary(prepared)};
                previewReady.add(id);
                return summary;
            })();
            previewPending.set(id,job);
            try{return await job;}finally{previewPending.delete(id);}
        },
        async export(ids){
            if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw Error('请勾选要导出的 Vibe');
            const items=[];
            for(const id of ids)items.push(importVibeData(await read(id))[0]);
            return items;
        },
        async import({data,name,image}){
            if(importing)throw Error('已有 Vibe 正在导入，请等待完成后再试');
            if(pendingWrites.size||pendingIndex)throw Error('有未确认的 Vibe 保存，请先检查保存结果');
            const items=image?importVibeData({name,image:stripImage(image),encodings:{}},name):importVibeData(data,name);
            if(settings.vibeLibrary.length+items.length>128)throw Error('最多保存 128 个 Vibe，请先清理列表');
            const saved=[];
            importing=true;
            try{
                const prepared=[];
                for(const item of items){
                    const next=await preparePreview(item);
                    next.id=randomId();
                    prepared.push(next);
                }
                for(const item of prepared)pendingWrites.set(item.id,{item:structuredClone(item)});
                for(const item of prepared)saved.push(await write(item));
            }catch(error){
                throw Error(`已导入 ${saved.length} / ${items.length} 个 Vibe，${items.length-saved.length} 项未完成，可检查保存结果：${error.message}`);
            }finally{
                importing=false;
            }
            return saved;
        },
        async rename({id,name}){
            const item=await read(id),base=structuredClone(item);
            item.name=String(name||'Vibe').slice(0,100);
            return write(item,{base});
        },
        async delete(id){
            await st('delete',{path:filePath(id)});
            pendingWrites.delete(id);
            previewReady.delete(id);
            const previous=structuredClone(settings.vibeLibrary);
            settings.vibeLibrary=settings.vibeLibrary.filter(item=>item.id!==id);
            try{await persist();pendingIndex=false;}
            catch(error){settings.vibeLibrary=previous;pendingIndex=true;throw error;}
        },
    };
}
