import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/cards.api'

export const templatesService      = (campusId, archived) => handleApiCall(() => a.templatesApi(campusId, archived), 'Templates could not be loaded')
export const templateService       = (campusId, id)       => handleApiCall(() => a.templateApi(campusId, id), 'The template could not be loaded')
export const createTemplateService = (campusId, body)     => handleApiCall(() => a.createTemplateApi(campusId, body), 'The template could not be saved')
export const updateTemplateService = (campusId, id, body) => handleApiCall(() => a.updateTemplateApi(campusId, id, body), 'The template could not be saved')
export const uploadAssetService    = (campusId, file)     => handleApiCall(() => a.uploadAssetApi(campusId, file), 'The picture could not be uploaded')

export const peopleService = (campusId, params)   => handleApiCall(() => a.peopleApi(campusId, params), 'The list could not be loaded')
export const sampleService = (campusId) => handleApiCall(() => a.sampleApi(campusId), 'The campus details could not be loaded')
export const personService = (campusId, type, id) => handleApiCall(() => a.personApi(campusId, type, id), 'The details could not be loaded')

export const issuesService        = (campusId)               => handleApiCall(() => a.issuesApi(campusId), 'Issued cards could not be loaded')
export const issueService         = (campusId, id)           => handleApiCall(() => a.issueApi(campusId, id), 'This issue could not be loaded')
export const createIssueService   = (campusId, body)         => handleApiCall(() => a.createIssueApi(campusId, body), 'Could not issue')
export const updateIssueService   = (campusId, id, body)     => handleApiCall(() => a.updateIssueApi(campusId, id, body), 'Could not save')
export const withdrawIssueService = (campusId, id, reason)   => handleApiCall(() => a.withdrawIssueApi(campusId, id, reason), 'Could not withdraw')
export const reissueService       = (campusId, id)           => handleApiCall(() => a.reissueApi(campusId, id), 'Could not re-issue')
export const updateItemService    = (campusId, id, itemId, body) => handleApiCall(() => a.updateItemApi(campusId, id, itemId, body), 'Could not save')

export const usesService        = (campusId)                => handleApiCall(() => a.usesApi(campusId), 'Could not load the printouts')
export const setUseService      = (campusId, purpose, templateId) => handleApiCall(() => a.setUseApi(campusId, purpose, templateId), 'Could not save')
export const printDesignService = (campusId, purpose)       => handleApiCall(() => a.printDesignApi(campusId, purpose), 'Could not load the print design')

export const myCardsService = () => handleApiCall(() => a.myCardsApi(), 'Your cards could not be loaded')
export const verifyService  = (code) => handleApiCall(() => a.verifyApi(code), 'This number could not be checked')
export const documentPrintService = (campusId, templateId, body) => handleApiCall(() => a.documentPrintApi(campusId, templateId, body), 'The document could not be prepared')
