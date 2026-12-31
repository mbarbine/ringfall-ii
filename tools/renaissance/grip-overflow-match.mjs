import {localStudy} from './local-match.mjs';
export {queueProfile as policy} from './queue-profile.mjs';

export const {open,send,advance}=localStudy(true);
