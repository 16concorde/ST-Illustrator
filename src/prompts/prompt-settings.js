import {defaultTreeSettings,migrateTreeSettings,paramNames,validateTreeSettings} from './tree-settings.js';
export function initialPromptConfig(settings) {
    const saved = settings.promptConfig;
    // Older installations recorded their selected world in extension settings.
    const config = saved ? migrateTreeSettings(saved) : defaultTreeSettings(settings.world ? 'external' : 'builtin');
    if(saved?.treeRevision===5)return config;
    return validateTreeSettings({...config,capture:{start:settings.startTag,end:settings.endTag}});
}
export function promptParameters(config){validateTreeSettings(config);return {version:2,parameters:Object.entries(paramNames).map(([id,name])=>({id,name,scope:'parameter',value:config.params[id]}))};}
export function updatePromptParameters(config,values){config=migrateTreeSettings(config);const params={...config.params};for(const key of Object.keys(paramNames))if(Object.hasOwn(values,key))params[key]=values[key];return validateTreeSettings({...config,params});}
