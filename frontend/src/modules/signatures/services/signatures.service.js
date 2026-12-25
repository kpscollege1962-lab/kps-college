import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/signatures.api'

export const mySignatureService = () => handleApiCall(() => a.getMySignatureApi(), 'Could not load your signature')
export const saveMySignatureService = (image) => handleApiCall(() => a.saveMySignatureApi(image), 'Could not save the signature')
export const removeMySignatureService = () => handleApiCall(() => a.removeMySignatureApi(), 'Could not remove the signature')
export const saveStampService = (campusId, image) => handleApiCall(() => a.saveStampApi(campusId, image), 'Could not save the stamp')
export const removeStampService = (campusId) => handleApiCall(() => a.removeStampApi(campusId), 'Could not remove the stamp')
export const dmcSigningService = (campusId, examId, classGroupId) => handleApiCall(() => a.dmcSigningApi(campusId, { examId, classGroupId }), 'Could not load the signatures')
export const signDmcService = (campusId, body) => handleApiCall(() => a.signDmcApi(campusId, body), 'Could not sign')
export const issueSigningService = (campusId, issueId) => handleApiCall(() => a.issueSigningApi(campusId, issueId), 'Could not load the signatures')
export const signIssueService = (campusId, issueId, slot) => handleApiCall(() => a.signIssueApi(campusId, issueId, slot), 'Could not sign')
export const withdrawSignatureService = (campusId, signatureId) => handleApiCall(() => a.withdrawSignatureApi(campusId, signatureId), 'Could not take the signature back')
