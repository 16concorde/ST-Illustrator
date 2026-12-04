import {stageError} from '../platform/request-errors.js';
export const DEFAULT_GENERATION_TIMEOUT_MS=60000;
export const DEFAULT_WAKE_GRACE_MS=2500;
const SUSPEND_OVERSHOOT_MS=1000;
export function generationTimeoutSeconds(value){const number=Number(value);return Number.isFinite(number)&&number>=5&&number<=180?Math.round(number):DEFAULT_GENERATION_TIMEOUT_MS/1000;}
// Includes response-body consumption even when a host bridge ignores AbortSignal.
// Grants a single bounded grace window when a suspended/backgrounded tab wakes
// past the deadline so an already-arrived response is not falsely aborted.
export async function withGenerationTimeout(run,{timeoutMs=DEFAULT_GENERATION_TIMEOUT_MS,wakeGraceMs=DEFAULT_WAKE_GRACE_MS,source='nai-generation',doc=globalThis.document,now=Date.now}={}){
    const controller=new AbortController(),startedAt=now();
    let timer,graceUsed=false,wasHidden=doc?.visibilityState==='hidden',lastVisibleAt=wasHidden?0:startedAt;
    const onVisibility=()=>{
        if(doc?.visibilityState==='hidden')wasHidden=true;
        else if(doc?.visibilityState==='visible')lastVisibleAt=now();
    };
    doc?.addEventListener?.('visibilitychange',onVisibility);
    try{return await Promise.race([Promise.resolve().then(()=>run(controller.signal)),new Promise((_,reject)=>{
        const fail=()=>{
            const error=stageError(source,Object.assign(Error('timeout'),{name:'TimeoutError'}));
            error.localGenerationTimeout=true;
            error.message=`单张生图超过 ${Math.ceil(timeoutMs/1000)} 秒，已中止本地等待，不会自动重试；开启云端排队时进入有限未知结果保护，稍后由云端放行。NAI 服务端可能仍在处理。`;
            reject(error);controller.abort();
        };
        const onTimeout=()=>{
            const current=now(),overshoot=current-(startedAt+timeoutMs);
            const recentlyWoke=wasHidden&&doc?.visibilityState!=='hidden'&&lastVisibleAt>0&&current-lastVisibleAt<=wakeGraceMs;
            if(!graceUsed&&wakeGraceMs>0&&(overshoot>=SUSPEND_OVERSHOOT_MS||recentlyWoke)){
                graceUsed=true;
                timer=setTimeout(fail,wakeGraceMs);
                return;
            }
            fail();
        };
        timer=setTimeout(onTimeout,timeoutMs);
    })]);}finally{clearTimeout(timer);doc?.removeEventListener?.('visibilitychange',onVisibility);}
}
