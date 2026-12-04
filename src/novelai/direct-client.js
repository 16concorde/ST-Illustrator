import {bytesBase64} from '../platform/byte-encoding.js';
import {prepareVibePreview} from '../vibe/vibe-image.js';
import {createVibeStore} from '../vibe/vibe-store.js';
import {normalizeNAICharacterRequest} from '../prompts/multi-character.js';
import {reportNAIFailure} from './nai-diagnostics.js';
import {generationTimeoutSeconds} from '../generation/generation-timeout.js';
import {prepareGeneration,sendPrepared} from '../generation/generation-lifecycle.js';
import {resolveVibes,vibeSummary,vibeModelKeys,stripImage} from '../vibe/vibe.js';
import {randomId} from '../platform/browser-crypto.js';
import {checkedFetch,stageError,redactErrorText} from '../platform/request-errors.js';
import {varietyBoostSigma,effectiveGuidanceRescale} from '../core/core.js';
import {connectionSnapshot,assertConnection} from './nai-connection.js';
import {parseNAIImage,payloadSecrets,requestSummary} from './nai-response.js';

export function naiPayload(request,references={}){
    request=normalizeNAICharacterRequest(request);
    // NAI character protocol: AI placement, with matching positive/UC order.
    const characters=request.naiCharacters||[],center=()=>({x:0.5,y:0.5});
    const captions=negative=>characters.map((prompt,i)=>({char_caption:negative?(request.naiCharacterNegatives?.[i]??''):prompt,centers:[center()]}));
    return {action:'generate',input:request.prompt,model:request.model,parameters:{params_version:3,width:request.width,height:request.height,steps:request.steps,scale:request.scale,seed:request.seed,sampler:request.sampler,noise_schedule:request.scheduler,n_samples:1,negative_prompt:request.negative_prompt,qualityToggle:false,ucPreset:0,sm:false,sm_dyn:false,dynamic_thresholding:false,legacy:false,legacy_v3_extend:false,add_original_image:false,controlnet_strength:1,deliberate_euler_ancestral_bug:false,prefer_brownian:true,cfg_rescale:effectiveGuidanceRescale(request.model,request.cfg_rescale),uncond_scale:1,skip_cfg_above_sigma:varietyBoostSigma(request),use_coords:false,characterPrompts:characters.map((prompt,i)=>({prompt,uc:request.naiCharacterNegatives?.[i]??'',center:center()})),...references,v4_prompt:{caption:{base_caption:request.prompt,char_captions:captions(false)},use_coords:false,use_order:true},v4_negative_prompt:{caption:{base_caption:request.negative_prompt,char_captions:captions(true)}}}};
}
export function createDirectClient({settings,save,getHeaders,getKey,unzipPNG,fetchImpl=fetch,onDiagnostic=()=>{},runtime,persist=async()=>save(),preparePreview=prepareVibePreview,vibeStore}){
    const store=vibeStore??createVibeStore({settings,save,getHeaders,fetchImpl,persist,preparePreview});
    const prepareNAI=async(endpoint,body,{expectedKeyHash,connection=connectionSnapshot(settings),summary=''}={})=>{
        connection={...connection};assertConnection(settings,connection);
        const custom=connection.naiConnection==='custom';
        if(custom&&connection.endpointError)throw Error(connection.endpointError);
        if(custom&&endpoint==='encode-vibe'&&!connection.encodeEnabled)throw Error(connection.encodeError||'自定义接口已禁用在线 Vibe 编码；仍可导入和使用已有编码的 Vibe 文件');
        const url=custom?(endpoint==='encode-vibe'?connection.resolvedEncodeURL:connection.resolvedGenerationURL):'https://image.novelai.net/ai/'+endpoint;
        if(custom&&!url)throw Error(endpoint==='encode-vibe'?'自定义接口未配置有效的 Vibe 编码地址':'请先设置有效的自定义生图 URL');
        const key=await getKey(expectedKeyHash,connection);if(!key)throw Error('请先在「生成」页重新填写并保存当前连接的 API Key，用于当前浏览器直连');
        const source=endpoint==='encode-vibe'?'nai-encode':'nai-generation',serialized=JSON.stringify(body);
        const secrets=[key,...payloadSecrets(body)];
        const options={method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:serialized};
        let phase='prepared',httpStatus;
        const reset=()=>{phase='prepared';httpStatus=undefined;};
        const onError=custom?error=>{error.message=redactErrorText(error.message,secrets);return reportNAIFailure(error,{phase,source,protocol:new URL(url).protocol,httpStatus,runtime,onDiagnostic});}:undefined;
        return {source,secrets,reset,onError,send:signal=>{
            assertConnection(settings,connection);phase='fetch';httpStatus=undefined;
            return checkedFetch(source,url,{...options,signal,...(custom?{redirect:'error'}:{})},{fetchImpl,secrets,custom,summary:summary?requestSummary(summary,secrets):''}).then(async response=>{
                httpStatus=response.status;phase='body';let bytes;
                try{bytes=await response.arrayBuffer();}catch(error){if(!custom)throw stageError(source,error);throw stageError(source,Object.assign(Error('读取响应正文失败；结果尚不确定，不会自动重试'),{name:['TypeError','AbortError','TimeoutError'].includes(error?.name)?error.name:'Error'}));}
                phase='parse';return bytes;
            });
        }};
    };
    const prepareGenerate=async(request,scope={})=>{
        scope={...scope,connection:{...(scope.connection||connectionSnapshot(settings))}};
        assertConnection(settings,scope.connection);
        request=normalizeNAICharacterRequest(structuredClone(request));
        if(!Array.isArray(request.vibes)||request.vibes.length>4)throw Error('Vibe 列表格式错误，本插件最多启用 4 个');
        const library=[];
        for(const binding of request.vibes){const item=await store.read(binding.id);library.push({id:item.id,name:item.name,encodings:item.encodings});}
        const prepared=await prepareNAI('generate-image',naiPayload(request,resolveVibes(request.model,request.vibes,library)),{...scope,summary:request});
        return {...prepared,postprocess:bytes=>parseNAIImage(bytes,{unzipPNG,secrets:prepared.secrets})};
    };
    const prepareEncode=async({id,image,name,model,information},scope={})=>{
        const connection=scope.connection||connectionSnapshot(settings);
        assertConnection(settings,connection);
        information=Number(information);const modelKey=vibeModelKeys[model];
        if(!modelKey||!Number.isFinite(information)||information<0||information>1)throw Error('请选择 V4/V4.5 模型，信息提取量为 0～1');
        const item=id?await store.read(id):await store.preparePreview({name:String(name||'Vibe').slice(0,100),image:stripImage(image),encodings:{}}),key='ika-'+information;
        if(!id){
            if(store.hasPending())throw Error('请先检查上一次保存结果');
            const cached=await store.findEncodingItem({image:item.image,model,information});
            if(cached)return {cached:true,value:vibeSummary(cached)};
            if(settings.vibeLibrary.length>=128)throw Error('最多保存 128 个 Vibe');
            item.id=randomId();
        }
        if(Object.values(item.encodings?.[modelKey]??{}).some(v=>v.params?.information_extracted===information&&v.encoding))return {cached:true,value:vibeSummary(item)};
        if(!item.image)throw Error('这个 Vibe 没有原图，无法重新编码');
        const original=stripImage(item.image);
        const prepared=await prepareNAI('encode-vibe',{image:original,model,information_extracted:information},{...scope,connection});
        return {...prepared,postprocess:async bytes=>{
            const encoding=bytesBase64(new Uint8Array(bytes));
            if(!encoding)throw Error('NAI 未返回 Vibe 编码');
            const latest=id?await store.read(id):item,base=id?structuredClone(latest):undefined;
            if(latest.image!==item.image)throw Error('Vibe 原图已改变，编码未覆盖当前文件');
            (latest.encodings[modelKey]??={})[key]={encoding,params:{information_extracted:information}};
            return store.write(latest,{base});
        }};
    };
    return {
        readMigrationVibe:store.readMigrationVibe,
        stageMigrationVibe:store.stageMigrationVibe,
        list:store.list,
        findEncoding:store.findEncoding,
        pending:store.pending,
        retry:store.retry,
        preview:store.preview,
        export:store.export,
        import:store.import,
        rename:store.rename,
        delete:store.delete,
        prepareGenerate,
        prepareEncode,
        async encode(body,scope={}){
            const prepareScope={canContinue:scope.canContinue,signal:scope.signal,...(scope.prepareTimeoutMs!==undefined?{timeoutMs:scope.prepareTimeoutMs}:{})};
            const prepared=await prepareGeneration(()=>prepareEncode(body,scope),prepareScope);
            if(prepared.cached)return prepared.value;
            return sendPrepared(prepared,{...scope,timeoutMs:180000});
        },
        async generate(request,scope={}){
            const prepareScope={canContinue:scope.canContinue,signal:scope.signal,...(scope.prepareTimeoutMs!==undefined?{timeoutMs:scope.prepareTimeoutMs}:{})};
            const prepared=await prepareGeneration(()=>prepareGenerate(request,scope),prepareScope);
            return sendPrepared(prepared,{...scope,timeoutMs:scope.timeoutMs??generationTimeoutSeconds(settings.generationTimeoutSeconds)*1000});
        },
    };
}
