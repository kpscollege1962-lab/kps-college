import api from '@/lib/api'

const base = (campusId) => `/campuses/${campusId}/cards`

// templates (designs)
export const templatesApi      = (campusId, archived = false) => api.get(`${base(campusId)}/templates`, { params: { archived } })
export const templateApi       = (campusId, id)       => api.get(`${base(campusId)}/templates/${id}`)
export const createTemplateApi = (campusId, body)     => api.post(`${base(campusId)}/templates`, body)
export const updateTemplateApi = (campusId, id, body) => api.patch(`${base(campusId)}/templates/${id}`, body)
export const uploadAssetApi    = (campusId, file) => {
  const form = new FormData()
  form.append('picture', file)
  return api.post(`${base(campusId)}/assets`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
}

// people (issue picker, designer preview)
export const peopleApi = (campusId, params) => api.get(`${base(campusId)}/people`, { params })
export const sampleApi = (campusId) => api.get(`${base(campusId)}/sample`)
export const personApi = (campusId, type, id) => api.get(`${base(campusId)}/people/${type}/${id}`)

// issues
export const issuesApi       = (campusId)                 => api.get(`${base(campusId)}/issues`)
export const issueApi        = (campusId, id)             => api.get(`${base(campusId)}/issues/${id}`)
export const createIssueApi  = (campusId, body)           => api.post(`${base(campusId)}/issues`, body)
export const updateIssueApi  = (campusId, id, body)       => api.patch(`${base(campusId)}/issues/${id}`, body)
export const withdrawIssueApi = (campusId, id, reason)    => api.post(`${base(campusId)}/issues/${id}/withdraw`, { reason })
export const reissueApi      = (campusId, id)             => api.post(`${base(campusId)}/issues/${id}/reissue`)
export const updateItemApi   = (campusId, id, itemId, body) => api.patch(`${base(campusId)}/issues/${id}/items/${itemId}`, body)

// printouts: the design each printout uses (admit card, result card, fee card, roll slip)
export const usesApi        = (campusId)                  => api.get(`${base(campusId)}/uses`)
export const setUseApi      = (campusId, purpose, templateId) => api.put(`${base(campusId)}/uses/${purpose}`, { templateId })
export const printDesignApi = (campusId, purpose)         => api.get(`${base(campusId)}/print-design/${purpose}`)

// own cards; public check
export const myCardsApi = () => api.get('/me/cards')
export const verifyApi  = (code) => api.get(`/public/cards/${encodeURIComponent(code)}`)
// the school's own documents: the design + each chosen person's details, to print
export const documentPrintApi = (campusId, templateId, body) => api.post(`${base(campusId)}/documents/${templateId}/print`, body)
