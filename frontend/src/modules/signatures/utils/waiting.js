// What waits for the signed-in person (step 54; since step 66 a missing signature for a digitally signed
// document): shared by the pop-up and the Home box
// tells the Home "Waiting for you" box to load again
export const WAITING_CHANGED = 'kps:waiting-changed'
export const KIND_TEXT = { signature: 'Signature missing', sign: 'Waiting for your signature', issue: 'Ready to issue', approve: 'Waiting for your approval' }
