import {maskReasoning,visibleBodyBlocks} from '../core/core.js';

// Only an entire visible line is a separator. User text is never a regexp.
export function parseGenerationBody(text,pattern,format={},marker=''){
    const original=String(text??''),visible=maskReasoning(original,format),blocks=visibleBodyBlocks(original,visible,pattern),positions=[];
    marker=String(marker||'').trim();
    if(marker&&!/[\r\n]/.test(marker)){
        let offset=0;
        for(const line of visible.split('\n')){
            const token=line.trim(),matches=token===marker;
            const start=offset+line.indexOf(token);
            if(matches&&!blocks.some(b=>start>=b.start&&start<b.start+b.raw.length))positions.push({start,end:start+token.length});
            offset+=line.length+1;
        }
    }
    const last=blocks.at(-1),position=positions[0];
    const marked=last&&positions.length===1&&position.start<last.start&&!visible.slice(position.end,last.start).trim()?last:null;
    return {blocks,marked};
}
export function generationCandidates(parsed,{streaming=false,eggEnabled=false}={}){
    const last=parsed.blocks.at(-1);
    return parsed.blocks.flatMap(block=>{
        if(!block.prompt.trim()||block.layout?.metadataStatus==='blocked')return [];
        // A later token can add another separator/tag. Keep just the tail until
        // completion even with an explicit marker, so ambiguous output is safe.
        if(eggEnabled&&streaming&&block===last)return [];
        return [{block,egg:eggEnabled&&block===last&&(!streaming||block===parsed.marked)}];
    });
}
