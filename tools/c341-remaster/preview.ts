/** Build and verify the saved C341 overlay, then use the shared local preview. */
import {startContentPreview} from '../content/preview';
import {buildC341Overlay,verifyC341Overlay} from './publish';
const built=buildC341Overlay();verifyC341Overlay(built);
await startContentPreview(built.overlay,4192);
console.log(JSON.stringify({pid:process.pid,overlay:built.overlay,url:'http://127.0.0.1:4192/?service='+encodeURIComponent(built.report.selectedLaunch!)}));
