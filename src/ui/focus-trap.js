const FOCUSABLE_SELECTOR='button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]';

export function focusableElements(container,{selector=FOCUSABLE_SELECTOR}={}){
    return [...container.querySelectorAll(selector)].filter(
        el=>el.getClientRects().length&&!el.closest('[hidden],[inert]'),
    );
}

export function trapFocusTab(event,container,{doc=container.ownerDocument,selector=FOCUSABLE_SELECTOR,boundary=container}={}){
    if(event.key!=='Tab')return false;
    const items=focusableElements(container,{selector});
    const first=items[0],last=items.at(-1),active=doc.activeElement;
    const inside=container.contains(active);
    if(!items.length||!inside||(event.shiftKey&&(active===first||active===boundary))||(!event.shiftKey&&active===last)){
        event.preventDefault();
        (event.shiftKey?last:first)?.focus();
        return true;
    }
    return false;
}
