import {randomId} from '../platform/browser-crypto.js';
const regexFamily=name=>/^喵喵文生图[1-4]-/.test(name||'')?name.replace(/-\d{4}$/,''):null;
function matchesRegexRule(existing, rule) {
    const family = regexFamily(rule.scriptName);
    return (rule.id && existing.id === rule.id)
        || (rule.scriptName && existing.scriptName === rule.scriptName)
        || (family && regexFamily(existing.scriptName) === family);
}
export function mergeRegexRules(existing,incoming,makeId=randomId){
    const list=Array.isArray(incoming)?incoming:[incoming];
    for(const rule of list)if(!rule||typeof rule.findRegex!=='string'||!rule.findRegex||typeof rule.replaceString!=='string')throw Error('不是有效的酒馆正则文件');
    let merged=structuredClone(existing);
    for(const rule of list){
        const matches=merged.map((item,index)=>({item,index})).filter(({item})=>matchesRegexRule(item,rule));
        const replacement={...structuredClone(rule),id:matches[0]?.item.id||rule.id||makeId()};
        if(!matches.length){merged.push(replacement);continue;}
        const first=matches[0].index,duplicates=new Set(matches.slice(1).map(({index})=>index));
        merged=merged.map((item,index)=>index===first?replacement:item).filter((_,index)=>!duplicates.has(index));
    }
    return merged;
}
export async function installBundledRegex(rules, {read, write, confirmReplace}) {
    if (!Array.isArray(rules) || !rules.length) throw Error('内置正则资源为空或格式无效');
    let existing = read();
    if (confirmReplace) {
        const count = existing.filter(item => rules.some(rule => rule && matchesRegexRule(item, rule))).length;
        if (count) {
            if (!await confirmReplace(count)) return false;
            existing = read();
        }
    }
    if (!confirmReplace) {
        const missing = rules.filter(rule => !existing.some(item => rule && matchesRegexRule(item, rule)));
        if (missing.length) await write(mergeRegexRules(existing, missing));
        return true;
    }
    // Replace matching slots and remove their duplicates in a single host write.
    await write(mergeRegexRules(existing, rules));
    return true;
}
