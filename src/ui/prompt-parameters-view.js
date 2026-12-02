import {uiNode as node} from './dom.js';
import {createPromptAutosave} from './prompt-autosave.js';

const hints={彩蛋位置:'填写希望触发彩蛋的位置标记，请手动核对使用预设的 <XML> 标签',张数:'填写希望生成的图片数量，例如 2~3。'};
export function createPromptParametersView({read,save,onError}){
    const root=node('section',undefined,'ika-section ika-prompt-basics'),fields=node('div',undefined,'ika-prompt-fields'),status=node('p','','ika-muted');status.setAttribute('role','status');status.id='ika-prompt-basic-status';
    root.append(node('h3','基础配置'),fields,status);
    let disposed=false,snapshot,controls=[];const composing=new Set();
    const retry=node('button','重试保存','ika-button');retry.type='button';retry.hidden=true;root.append(retry);
    const report=error=>{if(disposed)return;status.textContent=error.message;retry.hidden=false;for(const {input} of controls)input.setAttribute('aria-invalid','true');onError(error);};
    const autosave=createPromptAutosave({onError:report,run:async()=>{
        if(!snapshot)return;
        const submitted=Object.fromEntries(controls.map(({parameter,input})=>[parameter.id,input.value]));
        const values=Object.fromEntries(controls.filter(({parameter,input})=>parameter.value!==input.value).map(({parameter,input})=>[parameter.id,input.value]));
        if(!Object.keys(values).length)return;
        retry.hidden=true;
        const expected=Object.fromEntries(controls.map(({parameter})=>[parameter.id,parameter.value]));
        const result=await save(values,expected);synchronize(result,submitted);
        if(!disposed)status.textContent='';
        // Preserve the input node, selection and IME across confirmation.
    }});
    function synchronize(result,submitted){
        if(disposed)return;
        for(const control of controls){const value=result.parameters.find(m=>m.id===control.parameter.id)?.value;if(value===undefined)continue;const baseline=submitted?.[control.parameter.id]??control.parameter.value;
            if(control.input.value===baseline&&!composing.has(control.input)&&control.input.value!==value){const {selectionStart,selectionEnd}=control.input;control.input.value=value;if(document.activeElement===control.input)control.input.setSelectionRange(selectionStart,selectionEnd);}
            control.parameter={...control.parameter,value};
        }snapshot=result;
    }
    retry.onclick=()=>{void autosave.retry().catch(report);};
    const ready=Promise.resolve().then(read).then(value=>{
        if(disposed)return;snapshot=value;
        for(const parameter of value.parameters){
            const wrap=node('label',undefined,'ika-field'),input=node('input');input.type='text';input.value=parameter.value;input.maxLength=16000;input.setAttribute('aria-label',parameter.name);input.dataset.promptParam=parameter.id;
            const hint=node('small',hints[parameter.name]||'','ika-muted');hint.id='ika-param-hint-'+parameter.id;input.setAttribute('aria-describedby',hint.id+' '+status.id);
            input.oninput=()=>{input.removeAttribute('aria-invalid');autosave.schedule();};input.onchange=()=>{void autosave.flush().catch(report);};input.addEventListener('compositionstart',()=>{composing.add(input);autosave.compositionStart();});input.addEventListener('compositionend',()=>{composing.delete(input);autosave.compositionEnd();});
            const caption=node('span',parameter.name);
            const inputGroup=node('span',undefined,'ika-field-controls');inputGroup.append(input);
            wrap.append(caption,inputGroup,hint);fields.append(wrap);
            controls.push({parameter,input});
        }
    }).catch(report);
    return {element:root,refresh:async()=>{await ready;synchronize(await read());},retry:autosave.retry,commit:async()=>{await ready;await autosave.flush();},dispose(){disposed=true;autosave.dispose();}};
}
