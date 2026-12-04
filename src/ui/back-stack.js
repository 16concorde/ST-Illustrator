const stacks=new WeakMap();

export function pushBackHandler(win,handler){
    if(!win||typeof handler!=='function')return ()=>{};
    let state=stacks.get(win);
    if(!state){
        state={handlers:[],base:undefined,bridge:null};
        state.bridge=()=>{
            for(let i=state.handlers.length-1;i>=0;i--){
                if(state.handlers[i]()===true)return true;
            }
            return state.base?.()||false;
        };
        stacks.set(win,state);
    }
    if(!state.handlers.length){
        const current=win.__TAURITAVERN_HANDLE_BACK__;
        state.base=current===state.bridge?undefined:current;
        win.__TAURITAVERN_HANDLE_BACK__=state.bridge;
    }
    state.handlers.push(handler);
    let active=true;
    return ()=>{
        if(!active)return;
        active=false;
        const idx=state.handlers.lastIndexOf(handler);
        if(idx>=0)state.handlers.splice(idx,1);
        if(!state.handlers.length){
            if(win.__TAURITAVERN_HANDLE_BACK__===state.bridge)win.__TAURITAVERN_HANDLE_BACK__=state.base;
            state.base=undefined;
        }
    };
}
