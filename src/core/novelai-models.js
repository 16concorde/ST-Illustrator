export const NOVELAI_MODELS=Object.freeze([
    Object.freeze({id:'nai-diffusion-5-full',label:'V5 Full',selectable:true,isV5:true,varietyBoost:false,guidanceRescale:false,vibeKey:null,hashes:['657484A5','0ADF9AB7']}),
    Object.freeze({id:'nai-diffusion-5-curated',label:'V5 Curated',selectable:true,isV5:true,varietyBoost:false,guidanceRescale:false,vibeKey:null,hashes:['DB276663']}),
    Object.freeze({id:'nai-diffusion-5-full-medium',label:'V5 Full Medium',selectable:false,isV5:true,varietyBoost:false,guidanceRescale:false,vibeKey:null,hashes:['93F4BD30','70AB5786']}),
    Object.freeze({id:'nai-diffusion-4-5-full',label:'V4.5 Full',selectable:true,isV5:false,varietyBoost:true,guidanceRescale:true,vibeKey:'v4-5full',hashes:['4BDE2A90','1229B44F','B9F340FD','F3D95188']}),
    Object.freeze({id:'nai-diffusion-4-5-curated',label:'V4.5 Curated',selectable:true,isV5:false,varietyBoost:true,guidanceRescale:true,vibeKey:'v4-5curated',hashes:['C02D4F98','5AB81C7C','B5A2A797']}),
    Object.freeze({id:'nai-diffusion-4-full',label:'V4 Full',selectable:true,isV5:false,varietyBoost:true,guidanceRescale:true,vibeKey:'v4full',hashes:['37442FCA','4F49EC75','CA4B7203','79F47848','F6302A9D']}),
    Object.freeze({id:'nai-diffusion-4-curated-preview',label:'V4 Curated',selectable:true,isV5:false,varietyBoost:true,guidanceRescale:true,vibeKey:'v4curated',hashes:['7ABFFA2A','C1CCBA86','770A9E12']}),
    Object.freeze({id:'nai-diffusion-3',label:'V3 Anime',selectable:true,isV5:false,varietyBoost:true,guidanceRescale:true,vibeKey:null,hashes:['B0BDF6C1','C1E1DE52','7BCCAA2C','1120E6A9','8BA2AF87']}),
    Object.freeze({id:'nai-diffusion-furry-3',label:'V3 Furry',selectable:true,isV5:false,varietyBoost:true,guidanceRescale:true,vibeKey:null,hashes:['4BE8C60C','C8704949','37C2B166','F306816B','9CC2F394']}),
]);

export const novelAIModelById=Object.freeze(Object.fromEntries(NOVELAI_MODELS.map(model=>[model.id,model])));
export const selectableModelOptions=Object.freeze(NOVELAI_MODELS.filter(model=>model.selectable).map(model=>Object.freeze([model.id,model.label])));
export const vibeModelKeys=Object.freeze(Object.fromEntries(NOVELAI_MODELS.filter(model=>model.vibeKey).map(model=>[model.id,model.vibeKey])));

export const supportsVarietyBoost=model=>Boolean(novelAIModelById[model]?.varietyBoost);
export const supportsGuidanceRescale=model=>Boolean(novelAIModelById[model]?.guidanceRescale);
export const isV5Model=model=>Boolean(novelAIModelById[model]?.isV5||/^nai-diffusion-5(?:-|$)/.test(String(model||'')));
export const findModelBySourceHash=source=>NOVELAI_MODELS.find(model=>model.hashes.some(hash=>source.endsWith(' '+hash)))??null;
export const modelDisplayName=modelId=>novelAIModelById[modelId]?.label||'';
