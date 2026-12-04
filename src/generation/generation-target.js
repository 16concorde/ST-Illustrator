import {maskReasoning} from '../core/core.js';

// Tab cannot appear in \S prose tokens or ' ' + block.raw, and stays JSON/structuredClone safe.
const targetTag='\t';

function appendProse(tokens,text){
    for(const token of text.match(/\S/gu)??[])tokens.push(token);
}

function bodyTokens(text,blocks,raw,format){
    const visible=maskReasoning(text,format),tokens=[],positions=[];
    let end=0;
    for(const block of blocks){
        appendProse(tokens,visible.slice(end,block.start));
        if(block.raw===raw)positions.push(tokens.length);
        tokens.push(block.raw===raw?targetTag:' '+block.raw);
        end=block.start+block.raw.length;
    }
    appendProse(tokens,visible.slice(end));
    return {tokens,positions};
}

export function captureGenerationTag(text,blocks,block,format){
    const raw=block.raw,matches=blocks.filter(candidate=>candidate.raw===raw);
    const occurrence=matches.findIndex(candidate=>candidate.bodyIndex===block.bodyIndex);
    if(occurrence<0)return null;
    return {raw,occurrence,count:matches.length,...(matches.length>1?bodyTokens(text,blocks,raw,format):{})};
}

function movedAcrossPair(before,after,previous,current){
    if(before.length!==after.length)return false;
    const counts=new Map();
    const count=(tokens,from,to,change)=>{
        for(let i=from;i<to;i++)counts.set(tokens[i],(counts.get(tokens[i])??0)+change);
    };
    const balanced=()=>[...counts.values()].every(value=>value===0);
    count(before,0,previous,1);
    count(after,0,current,-1);
    if(balanced())return false;
    count(before,previous+1,before.length,1);
    count(after,current+1,after.length,-1);
    // The same content was reordered across this occurrence.
    return balanced();
}

// Each match scores two, with a one-point penalty for the proposed pair.
// An odd best score means every longest alignment needs that exact pair.
function hasUniquePair(before,after,previous,current){
    if(before.length===after.length&&before.every((token,index)=>token===after[index]))return true;
    if(movedAcrossPair(before,after,previous,current))return false;
    let start=0,endBefore=before.length,endAfter=after.length;
    while(start<endBefore&&start<endAfter&&before[start]===after[start]&&before[start]!==targetTag)start++;
    while(endBefore>start&&endAfter>start&&before[endBefore-1]===after[endAfter-1]&&before[endBefore-1]!==targetTag){
        endBefore--;
        endAfter--;
    }
    // Limit work on large edits. An unconfirmed duplicate cannot receive a result.
    if((endBefore-start)*(endAfter-start)>4_000_000)return false;
    const row=new Uint32Array(endAfter-start+1);
    for(let i=start;i<endBefore;i++){
        let diagonal=0;
        for(let j=start;j<endAfter;j++){
            const column=j-start+1,above=row[column];
            row[column]=Math.max(above,row[column-1],before[i]===after[j]?diagonal+(i===previous&&j===current?1:2):0);
            diagonal=above;
        }
    }
    return row.at(-1)%2===1;
}

export function resolveGenerationTag(target,text,blocks,format){
    const matches=blocks.filter(block=>block.raw===target.raw);
    if(matches.length!==target.count)return null;
    const block=matches[target.occurrence];
    if(target.count===1)return block;
    const {tokens,positions}=bodyTokens(text,blocks,target.raw,format);
    return hasUniquePair(target.tokens,tokens,target.positions[target.occurrence],positions[target.occurrence])?block:null;
}
