// Archive Lore — AGPL-3.0-only. Never mutate the host/Memory Books read cache.
import {loadWorldInfo as hostLoad,saveWorldInfo as hostSave} from '../../../world-info.js';
import {convertLegacyData,archiveBook} from './lore-namespace.js';
export async function loadWorldInfo(...args){const data=await hostLoad(...args);return archiveBook(data,args[0])?convertLegacyData(data):structuredClone(data);}
export async function saveWorldInfo(name,data,...args){return hostSave(name,convertLegacyData(data),...args);}
