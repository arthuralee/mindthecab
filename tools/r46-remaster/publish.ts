/** Publish the retained saved photographic R46 cab. */
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {publishR46Photo} from './photo';
export function publishR46(publicRoot=path.resolve('public')) {return publishR46Photo(publicRoot);}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(publishR46(),null,2));
