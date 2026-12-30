import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/signatures.api'

export const mySignatureService = () => handleApiCall(() => a.getMySignatureApi(), 'Could not load your signature')
export const saveMySignatureService = (image) => handleApiCall(() => a.saveMySignatureApi(image), 'Could not save the signature')
export const removeMySignatureService = () => handleApiCall(() => a.removeMySignatureApi(), 'Could not remove the signature')
export const myWaitingService = () => handleApiCall(() => a.myWaitingApi(), 'Could not load what waits for you')
export const userSignatureService = (userId) => handleApiCall(() => a.getUserSignatureApi(userId), 'Could not load the signature')
export const saveUserSignatureService = (userId, image) => handleApiCall(() => a.saveUserSignatureApi(userId, image), 'Could not save the signature')
export const removeUserSignatureService = (userId) => handleApiCall(() => a.removeUserSignatureApi(userId), 'Could not remove the signature')
export const stampService = (campusId) => handleApiCall(() => a.getStampApi(campusId), 'Could not load the school stamp')
export const saveStampService = (campusId, image) => handleApiCall(() => a.saveStampApi(campusId, image), 'Could not save the stamp')
export const removeStampService = (campusId) => handleApiCall(() => a.removeStampApi(campusId), 'Could not remove the stamp')
export const dmcSigningService = (campusId, examId, classGroupId) => handleApiCall(() => a.dmcSigningApi(campusId, { examId, classGroupId }), 'Could not load the signatures')
export const issueSigningService = (campusId, issueId) => handleApiCall(() => a.issueSigningApi(campusId, issueId), 'Could not load the signatures')
export const signingModesService = (campusId) => handleApiCall(() => a.signingModesApi(campusId), 'Could not load the signing settings')
export const saveSigningModesService = (campusId, modes) => handleApiCall(() => a.saveSigningModesApi(campusId, modes), 'Could not save the signing settings')
export const printSignsService = (campusId, doc, receivers = false) => handleApiCall(() => a.printSignsApi(campusId, { doc, ...(receivers ? { receivers: true } : {}) }), 'Could not load the signatures')
