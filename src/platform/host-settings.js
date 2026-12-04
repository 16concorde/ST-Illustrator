import {SaveCancelledError} from './settings-save.js';

export async function readHostExtensionSettings({
    fetchSettings,
    isCurrent=()=>true,
    readError=status=>`宿主读取失败（HTTP ${status}）`,
    formatError='宿主设置格式异常',
}){
    if(!isCurrent())throw new SaveCancelledError();
    const response=await fetchSettings();
    if(!response.ok){
        const message=typeof readError==='function'?readError(response.status):readError;
        throw Error(message);
    }
    const payload=await response.json();
    const remote=JSON.parse(payload.settings)?.extension_settings;
    if(!remote||typeof remote!=='object'||Array.isArray(remote))throw Error(formatError);
    if(!isCurrent())throw new SaveCancelledError();
    return remote;
}

// Exposes staged panel/prompt edits through the live host settings reference
// without mutating runtime values before host read-back confirmation.
export function createPendingSettingsView(settings,{getPendingPanel,getPendingPrompt,delimiterPattern}){
    const promptDerived=(prompt,key)=>{
        if(!prompt)return undefined;
        if(key==='promptConfig')return prompt;
        if(key==='startTag')return prompt.capture.start;
        if(key==='endTag')return prompt.capture.end;
        if(key==='pattern')return delimiterPattern(prompt.capture.start,prompt.capture.end);
        return undefined;
    };
    const hasPromptDerived=(prompt,key)=>Boolean(prompt&&(key==='promptConfig'||key==='startTag'||key==='endTag'||key==='pattern'));

    return new Proxy(settings,{
        get(target,key){
            const panel=getPendingPanel();
            if(panel&&Object.hasOwn(panel,key))return panel[key];
            const prompt=getPendingPrompt();
            if(hasPromptDerived(prompt,key))return promptDerived(prompt,key);
            return Reflect.get(target,key);
        },
        ownKeys(target){
            const panel=getPendingPanel(),prompt=getPendingPrompt();
            if(!panel&&!prompt)return Reflect.ownKeys(target);
            const extra=[
                ...(panel?Object.keys(panel):[]),
                ...(prompt?['promptConfig','startTag','endTag','pattern']:[]),
            ];
            return [...new Set([...Reflect.ownKeys(target),...extra])];
        },
        getOwnPropertyDescriptor(target,key){
            const panel=getPendingPanel();
            if(panel&&Object.hasOwn(panel,key))return {enumerable:true,configurable:true,value:panel[key]};
            const prompt=getPendingPrompt();
            if(hasPromptDerived(prompt,key))return {enumerable:true,configurable:true,value:promptDerived(prompt,key)};
            return Reflect.getOwnPropertyDescriptor(target,key);
        },
    });
}
