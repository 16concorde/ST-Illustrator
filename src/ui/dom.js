export function uiNode(tag,text,cls,ownerDocument=document){
    const element=ownerDocument.createElement(tag);
    if(text!==undefined)element.textContent=text;
    if(cls)element.className=cls;
    return element;
}
