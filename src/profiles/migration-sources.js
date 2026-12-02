import {defaults,normalizeProfile,buildRequest} from '../core/core.js';
import {selectedPreset} from '../novelai/novelai-presets.js';
import {deviceRecord} from '../platform/device-database.js';
import {hostFetch} from '../platform/host-fetch.js';
import {importVibeData,vibeModelKeys} from '../vibe/vibe.js';

export const migrationSources = {miao_nai_image:'喵喵文生图',baibai_image:'柏宝绘','st-chatu8':'智绘姬'};
const pick = (source, keys) => Object.fromEntries(keys.filter(k => source[k] !== undefined).map(k=>[k,source[k]]));
const checkedArray = value => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw Error('来源索引格式无效');
    return value;
};
const presetText=(model,kind,id)=>String(selectedPreset(model,kind,id)[kind==='quality'?'suffix':'prefix']??'').replace(/, $/,'');
const baiV5Negative='text, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, long neck, blurry, poorly drawn, unfinished, plastic skin, waxy skin, oversaturated, washed out';
function baiDefaults(model){
    let quality=presetText(model,'quality','standard'),negative=presetText(model,'uc','heavy');
    if(model==='nai-diffusion-4-5-full')quality='location, '+quality;
    if(model==='nai-diffusion-4-5-curated')quality='location, masterpiece, no text, -0.8::feet::, rating:general';
    if(model==='nai-diffusion-5-full')negative+=', '+baiV5Negative;
    return {quality,negative};
}
function dictionary(value){
    if(value===undefined)return {};
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('来源索引格式无效');
    return value;
}

function decodeText(value) {
    if (value instanceof ArrayBuffer) value = new TextDecoder().decode(value);
    if (typeof value !== 'string') return value;
    let text = value.trim();
    if (text.startsWith('data:')) {
        const comma = text.indexOf(',');
        text = /;base64$/i.test(text.slice(0,comma)) ? text.slice(comma+1) : decodeURIComponent(text.slice(comma+1));
    }
    if (!text.startsWith('{')) text = new TextDecoder().decode(Uint8Array.from(atob(text),c=>c.charCodeAt(0)));
    return JSON.parse(text);
}
async function serverText(path, allowed, fetchFile) {
    if (typeof path !== 'string' || (!allowed.test(path)||['.','..'].includes(path.split('/').at(-1)))) throw Error('来源 Vibe 文件路径无法核实');
    const response = await fetchFile('/'+path.replace(/^\//,''),{cache:'no-store',redirect:'error'});
    if (!response.ok) throw Error('来源 Vibe 正文读取失败（HTTP '+response.status+'）');
    if (Number(response.headers.get('content-length'))>64*1024*1024) throw Error('Vibe 正文超过 64 MiB');
    const text=await response.text();
    if (text.length>64*1024*1024) throw Error('Vibe 正文超过 64 MiB');
    return decodeText(text);
}

export async function readMigrationSource(source, settings, {fetchFile=hostFetch, database=globalThis.indexedDB}={}) {
    if (!Object.hasOwn(migrationSources,source)) throw Error('未知迁移来源');
    const result={found:settings!=null,profiles:[],vibes:[],issues:[]};
    if (settings==null) return result;
    if (typeof settings!=='object'||Array.isArray(settings)) throw Error('来源设置格式无效');
    function profile(raw,note,bindings=[],preview='') {
        try {
            const value=normalizeProfile({...pick(raw,[...Object.keys(defaults),'artists']),vibes:bindings.map(b=>pick(b,['id','key','strength']))});
            for(const field of ['positive','positiveSuffix','negative'])if(typeof value[field]!=='string')throw Error('提示词格式无效');
            if(!selectedPreset(value.model,'quality','standard').suffix)throw Error('目标尚不支持此模型');
            buildRequest(value,'migration sample');
            result.profiles.push({value,note,preview:typeof preview==='string'?preview:''});
        } catch(error) {result.issues.push((raw.name||'画师串')+'：'+error.message);}
    }
    async function vibe(id,name,load,members=[]) {
        try {
            if (!id || result.vibes.some(item=>item.id===id)) throw Error('来源 Vibe ID 缺失或重复');
            const raw=await load();
            if (!raw || (!raw.encodings&&!raw.image) || Array.isArray(raw.vibes)) throw Error('Vibe 正文缺失或格式无效');
            const [data]=importVibeData({...raw,name:name||raw.name});
            for(const [model,variants] of Object.entries(raw.encodings??{}))for(const key of Object.keys(variants)){
                if(!Object.hasOwn(data.encodings[model]??{},key))result.issues.push((name||'Vibe')+'：'+model+' / '+key+' 含无效编码或暂不支持的蒙版，该变体需单独处理');
            }
            if(raw.image&&!data.image)throw Error('参考素材格式无效');
            if(!data.image&&!Object.keys(data.encodings).length)throw Error('仅有缩略图，缺少素材和编码');
            result.vibes.push({id,data,members});
        } catch(error) {result.issues.push((name||'Vibe')+'：'+(error instanceof SyntaxError?'Vibe 正文格式无效':error.message));}
    }
    if(source==='miao_nai_image'){
        for(const item of checkedArray(settings.vibeLibrary)){
            await vibe(item.id,item.name,async()=>{
                if(!/^[0-9a-f-]{36}$/i.test(item.id))throw Error('来源 ID 无效');
                const raw=await serverText('user/files/miao-vibe-'+item.id+'.json',/^user\/files\/miao-vibe-[a-f0-9-]{36}\.json$/i,fetchFile);
                if(raw.id!==item.id)throw Error('Vibe 文件与索引不匹配');
                return raw;
            });
        }
        for(const p of checkedArray(settings.profiles)){
            let note=p.positiveSuffix===undefined?'原记录未保存后置词。如有缺失，请从旧设置备份或原串文件恢复。':'保留前置、场景后置和负面词。';
            if(/text:|Scene Composition|Character \d+ Prompt/i.test([p.positive,p.positiveSuffix].join(' ')))note+=' 两个旧版对画面文字或结构化角色的解释不同，请核对。';
            profile(p,note,checkedArray(p.vibes),p.preview?.url);
        }
    } else if(source==='baibai_image'){
        const nai=settings.nai??{},library=checkedArray(nai.vibes),artists=checkedArray(nai.artistPresets);
        for(const item of library){
            await vibe(item.id,item.name,async()=>{
                let raw=item;
                if(item.dataPath?.startsWith('idb:'))raw=await deviceRecord(database,'baibai_image_vibes','vibes',item.dataPath.slice(4));
                else if(item.dataPath)raw=await serverText(item.dataPath,/^\/?user\/files\/bbi-vibe-[\w-]+\.json$/,fetchFile);
                if(!raw)throw Error('需要原设备、同浏览器及同一酒馆站点');
                const encodings=Object.fromEntries(Object.entries(raw.encodings??{}).map(([model,v])=>[model,{['ika-'+(v.infoExtracted??1)]:{encoding:v.encoding,params:{information_extracted:v.infoExtracted??1}}}]));
                return {...pick(raw,['image','thumbnail']),encodings};
            },[{group:item.group??'',order:library.indexOf(item),strength:item.strength??0.6}]);
        }
        const plans=nai.plans===undefined?[{...pick(nai,['model','steps','sampler','scale','cfgRescale','noiseSchedule','seed','varietyBoost','normalizeRefStrength','portraitSize','landscapeSize','orientationLock']),artistId:nai.activeArtistId,vibeIds:library.filter(v=>v.enabled).map(v=>v.id),name:'旧方案'}]:checkedArray(nai.plans);
        for(const artist of artists){
            for(const plan of [null,...plans.filter(p=>p.artistId===artist.id)]){
                const model=plan?(plan.model??'nai-diffusion-5-full'):defaults.model,baseline=baiDefaults(model),raw={name:artist.name,positive:artist.prompt??'',positiveSuffix:artist.quality?.trim()||baseline.quality,negative:artist.negative?.trim()||baseline.negative,model,qualityPreset:'none',ucPreset:'none'};
                let note='仅画师串，生成参数采用目标默认值。',bindings=[];
                if(plan){
                    raw.name+=' · '+plan.name;
                    Object.assign(raw,{sampler:'k_euler',steps:28,scale:5.5,varietyBoost:true},pick(plan,['sampler','scale','steps','varietyBoost']));
                    raw.guidanceRescale=plan.cfgRescale??0;raw.scheduler=plan.noiseSchedule??defaults.scheduler;raw.seed=Number(plan.seed||0)||-1;
                    const size=(plan.orientationLock==='landscape'?(plan.landscapeSize??'1216×832'):(plan.portraitSize??'832×1216')).match(/^(\d+)[x×](\d+)$/i);
                    if(size){raw.width=+size[1];raw.height=+size[2];}
                    note='采用方案参数'+(plan.id&&plan.id===nai.activePlanId?'（当前方案）':'')+'。原方案的横竖尺寸组合和自然语言生成需核对。';
                    if(model==='nai-diffusion-5-full-medium'){result.issues.push(raw.name+'：目标不支持此固定参数模型');continue;}
                    if(model==='nai-diffusion-5-full'&&!artist.negative?.trim())note+=' 保留柏宝绘附加负面词。';
                    const ids=checkedArray(plan.vibeIds);
                    if(ids.some(id=>!library.some(v=>v.id===id))){result.issues.push(raw.name+'：方案关联的 Vibe 不存在');continue;}
                    bindings=library.filter(v=>ids.includes(v.id)).map(v=>({id:v.id,key:Object.keys(result.vibes.find(row=>row.id===v.id)?.data.encodings[vibeModelKeys[model]]??{})[0],strength:v.strength??0.6}));
                    const total=bindings.reduce((sum,v)=>sum+Number(v.strength),0);
                    if((plan.normalizeRefStrength??true)&&total>1)for(const v of bindings)v.strength/=total;
                }
                profile(raw,note,bindings);
            }
        }
        for(const plan of plans)if(plan.artistId&&!artists.some(a=>a.id===plan.artistId))result.issues.push((plan.name||'方案')+(plan.artistId.startsWith('bi_')?'：内置画师串需要核对来源版本':'：关联的画师串缺失'));
    } else {
        const model=settings.novelaimode??defaults.model;
        const aqt=settings.AQT_novelai!==''?presetText(model,'quality','standard'):'';
        const uc={heavy:'heavy',light:'light',humanfocus:'humanFocus',furryfocus:'furryFocus'}[String(settings.UCP_novelai??'Heavy').toLowerCase().replace(/[ _-]/g,'')]??'none';
        const negativeBase=presetText(model,'uc',model==='nai-diffusion-4-5-curated'&&uc==='light'?'heavy':uc);
        for(const [name,p] of Object.entries(dictionary(settings.yushe))){
            profile({name,model,positive:p.fixedPrompt??'',positiveSuffix:[p.fixedPrompt_end,aqt].filter(Boolean).join(', '),negative:[negativeBase,p.negativePrompt].filter(Boolean).join(', '),qualityPreset:'none',ucPreset:'none'},settings.yusheid_novelai===name?'当前使用。':'');
        }
        const refs=new Map();
        function member(p,group,order){
            if(!p?.vibeDataId){if(p?.imageId)result.issues.push(group+'：仅参考素材/未编码');return;}
            const list=refs.get(p.vibeDataId)??[];refs.set(p.vibeDataId,list);
            list.push({group,order,strength:p.strength??0.6,name:p.name??group});
        }
        for(const [name,p] of Object.entries(dictionary(settings.vibePresets)))member(p,name,0);
        for(const [name,g] of Object.entries(dictionary(settings.vibeGroups)))checkedArray(g.vibes).forEach((p,i)=>member(p,g.name??name,i));
        for(const [id,members] of refs)await vibe(id,members[0].name,async()=>{
            const path=settings.configImageStorage?.[id]?.path;
            if(path){
                try{return await serverText(path,/^\/?user\/images\/chatu8_config\/[\w.-]+$/,fetchFile);}catch(error){if(!database)throw error;}
            }
            const row=await deviceRecord(database,'chatu8_config_images','config_images',id);
            if(!row?.data||row.id!==id)throw Error('需要原设备、同浏览器及同一酒馆站点');
            return decodeText(row.data);
        },members);
    }
    return result;
}
