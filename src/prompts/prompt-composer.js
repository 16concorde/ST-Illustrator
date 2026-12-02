import {composeTreePrompt} from './tree-composer.js';
import {validateCaptureProtocol} from './prompt-runtime-renderer.js';
export function composePrompt(config,activation={}){
    const capture=activation.capture;
    if(capture&&(capture.start!==config.capture?.start||capture.end!==config.capture?.end))
        validateCaptureProtocol(config.capture,config.params?.eggMarker);
    return composeTreePrompt(config,activation);
}
