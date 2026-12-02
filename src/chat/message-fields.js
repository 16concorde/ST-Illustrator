// A saved record keeps its original field while new records get the ika name.
export function savedField(object, current, legacy) {
    return object && Object.hasOwn(object, legacy) && !Object.hasOwn(object, current) ? legacy : current;
}
export const imageMessageId = message => message?.[savedField(message,'ika_image_id','miao_nai_image_id')];
function entryField(object,names,key){
    if(key!==undefined)for(const name of names)if(Object.hasOwn(object?.[name]??{},key))return name;
    return savedField(object,...names);
}
export const snapshotFields=['ikaCharacterSnapshots','miaoCharacterSnapshots'];
export const captureFields=['ika_capture_by_swipe','miao_capture_by_swipe'];
export const snapshotField=(message,slot)=>entryField(message,snapshotFields,slot);
export const captureField=(extra,swipe)=>entryField(extra,captureFields,swipe);
