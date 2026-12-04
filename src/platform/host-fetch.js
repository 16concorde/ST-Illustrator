const BODY_METHODS=new Set(['json','text','blob','arrayBuffer','bytes']);

function raceBody(run,deadline,controller,response){
    const remaining=Math.max(0,deadline-Date.now());
    let timer;
    const timeout=new Promise((_,reject)=>{
        timer=setTimeout(()=>{
            reject(Error('酒馆请求超时，请刷新列表后确认结果'));
            controller.abort();
            try{response?.body?.cancel?.().catch(()=>{});}catch{}
        },remaining);
    });
    return Promise.race([Promise.resolve().then(run),timeout]).finally(()=>clearTimeout(timer));
}

function wrapBodyStream(body,deadline,controller,response){
    if(!body||typeof body.getReader!=='function')return body;
    return new Proxy(body,{
        get(target,prop,receiver){
            if(prop==='getReader'){
                return (...args)=>{
                    const reader=target.getReader(...args);
                    return new Proxy(reader,{
                        get(rTarget,rProp){
                            if(rProp==='read')return ()=>raceBody(()=>rTarget.read(),deadline,controller,response);
                            const value=Reflect.get(rTarget,rProp,rTarget);
                            return typeof value==='function'?value.bind(rTarget):value;
                        },
                    });
                };
            }
            const value=Reflect.get(target,prop,receiver);
            return typeof value==='function'?value.bind(target):value;
        },
    });
}

function wrapResponse(response,deadline,controller){
    if(!response||typeof response!=='object')return response;
    return new Proxy(response,{
        get(target,prop){
            if(BODY_METHODS.has(prop)&&typeof target[prop]==='function'){
                return (...args)=>raceBody(()=>target[prop](...args),deadline,controller,target);
            }
            if(prop==='body')return wrapBodyStream(target.body,deadline,controller,target);
            const value=Reflect.get(target,prop,target);
            return typeof value==='function'?value.bind(target):value;
        },
    });
}

// Some native bridges do not settle fetch on abort; race both headers and body reads.
export async function hostFetch(url,options={}, {fetchImpl=fetch,timeoutMs=30000}={}){
    const controller=new AbortController(),deadline=Date.now()+timeoutMs;
    let timer;
    try{
        const response=await Promise.race([
            Promise.resolve().then(()=>fetchImpl(url,{...options,signal:controller.signal})),
            new Promise((_,reject)=>{timer=setTimeout(()=>{reject(Error('酒馆请求超时，请刷新列表后确认结果'));controller.abort();},timeoutMs);}),
        ]);
        return wrapResponse(response,deadline,controller);
    }finally{clearTimeout(timer);}
}
