import {imageMessageId} from '../chat/message-fields.js';
import {parseBodyBlocks} from '../core/core.js';
import {resolveGenerationTag} from './generation-target.js';

const STORAGE_PREFIX='ika-pending-writebacks:';
const MAX_ENTRIES=50;
const TTL_MS=7*24*60*60*1000;

export function isValidChatId(chat){
    return typeof chat==='string'&&Boolean(chat)&&chat!=='undefined'&&chat!=='null';
}

// Disambiguates identically named chats across different cards/groups or copies.
export function currentChatKey(context){
    const chatId=String(context?.getCurrentChatId?.()??'');
    if(!isValidChatId(chatId))return '';
    const group=context?.groupId!=null&&String(context.groupId)!=='';
    const card=group?null:context?.characters?.[context?.characterId];
    const owner=group?`group:${context.groupId}`:card?.avatar?`card:${card.avatar}`:'';
    const integrity=typeof context?.chatMetadata?.integrity==='string'?context.chatMetadata.integrity:'';
    return JSON.stringify({owner,chatId,integrity});
}

function cloneSafe(value){
    try{return structuredClone(value);}
    catch{return JSON.parse(JSON.stringify(value));}
}

function validEntry(entry,now){
    if(!entry||typeof entry!=='object'||Array.isArray(entry))return false;
    if(!isValidChatId(entry.chat)||typeof entry.url!=='string'||!entry.url)return false;
    if(!Number.isInteger(entry.swipe)||entry.swipe<0)return false;
    if(!entry.tag||typeof entry.tag.raw!=='string'||!Number.isInteger(entry.tag.occurrence)||!Number.isInteger(entry.tag.count))return false;
    if(!Number.isFinite(entry.created)||now-entry.created>TTL_MS)return false;
    return true;
}

function defaultStorage(){
    try{return globalThis.localStorage??null;}catch{return null;}
}

// Lightweight per-account staging for images finished while the user left the
// original chat. Stores only metadata pointers (never blobs) and removes the
// storage key completely whenever the queue drains to empty.
export function createPendingWritebackStore({account='',storage=defaultStorage(),now=()=>Date.now()}={}){
    const key=STORAGE_PREFIX+(account||'default');
    let memory=[],storageWriteFailed=false;

    function readRaw(){
        if(!storage||storageWriteFailed)return memory;
        try{
            const raw=storage.getItem(key);
            if(!raw)return [];
            const parsed=JSON.parse(raw);
            return Array.isArray(parsed)?parsed:[];
        }catch{return memory;}
    }

    function writeRaw(list){
        const next=list.slice(-MAX_ENTRIES);
        memory=next;
        if(!storage)return;
        try{
            if(!next.length)storage.removeItem(key);
            else storage.setItem(key,JSON.stringify(next));
            storageWriteFailed=false;
        }catch{
            // Keep in-memory state authoritative once storage rejects writes (e.g. quota exceeded).
            storageWriteFailed=true;
        }
    }

    function load(){
        const ts=now(),raw=readRaw();
        const pruned=raw.filter(entry=>validEntry(entry,ts));
        if(pruned.length!==raw.length||pruned.length>MAX_ENTRIES)writeRaw(pruned);
        else memory=pruned;
        return memory;
    }

    function add(entry){
        const ts=now();
        const item={
            id:entry.id||`${ts}-${Math.random().toString(36).slice(2,8)}`,
            chat:entry.chat,
            messageId:entry.messageId||'',
            messageIndex:Number.isInteger(entry.messageIndex)?entry.messageIndex:-1,
            sendDate:entry.sendDate??null,
            isUser:Boolean(entry.isUser),
            name:typeof entry.name==='string'?entry.name:'',
            swipe:entry.swipe??0,
            tag:cloneSafe(entry.tag),
            url:entry.url,
            created:Number.isFinite(entry.created)?entry.created:ts,
            archive:entry.archive?cloneSafe(entry.archive):undefined,
        };
        if(!validEntry(item,ts))return null;
        const list=load().filter(existing=>!(existing.chat===item.chat&&existing.url===item.url));
        list.push(item);
        writeRaw(list);
        return item;
    }

    function forChat(chat){
        if(!isValidChatId(chat))return [];
        return load().filter(entry=>entry.chat===chat);
    }

    function removeIds(ids){
        const drop=new Set(ids);
        if(!drop.size)return;
        const current=load();
        const next=current.filter(entry=>!drop.has(entry.id));
        if(next.length!==current.length)writeRaw(next);
    }

    function removeByUrls(urls,normalize=value=>value){
        const drop=new Set((urls||[]).map(normalize));
        if(!drop.size)return;
        const current=load();
        const next=current.filter(entry=>!drop.has(normalize(entry.url)));
        if(next.length!==current.length)writeRaw(next);
    }

    function list(){return load().map(entry=>structuredClone(entry));}

    function clear(){writeRaw([]);}

    return {add,forChat,removeIds,removeByUrls,list,clear};
}

function resolveBlockOnMessage(message,swipe,tag,messagePattern,format){
    const active=(message.swipe_id??0)===swipe;
    const text=active?message.mes:message.swipes?.[swipe];
    if(typeof text!=='string')return null;
    const pattern=messagePattern(message,swipe);
    const all=parseBodyBlocks(text,pattern,format);
    return resolveGenerationTag(tag,text,all,format);
}

// Re-locate a message after reloading its chat. Prefers persistent messageId;
// falls back to floor + metadata + exact tag only when the message had never
// been saved with an id before the user left the chat.
export function matchPendingTarget(chat,{messageId,messageIndex,sendDate,isUser,name,swipe,tag},{messagePattern,reasoningFormat}){
    if(!Array.isArray(chat)||!chat.length)return null;
    const format=reasoningFormat();
    const check=message=>{
        const block=resolveBlockOnMessage(message,swipe,tag,messagePattern,format);
        return block?{message,block}:null;
    };

    if(messageId){
        const byId=chat.filter(candidate=>imageMessageId(candidate)===messageId);
        if(byId.length===1)return check(byId[0]);
        if(byId.length>1)return null;
    }

    const matchesMeta=candidate=>{
        if(!candidate||imageMessageId(candidate))return false;
        if(Boolean(candidate.is_user)!==Boolean(isUser))return false;
        if(sendDate!==null&&sendDate!==undefined&&candidate.send_date!==sendDate)return false;
        if(name&&candidate.name!==name)return false;
        return true;
    };

    const candidates=[];
    for(let i=0;i<chat.length;i++){
        const candidate=chat[i];
        if(!matchesMeta(candidate))continue;
        const matched=check(candidate);
        if(matched)candidates.push({index:i,...matched});
        if(candidates.length>1)return null;
    }
    if(candidates.length!==1)return null;
    const only=candidates[0];
    return {message:only.message,block:only.block};
}
