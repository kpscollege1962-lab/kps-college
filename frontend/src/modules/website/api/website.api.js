import api from '@/lib/api'

// Public website (no sign-in)
export const publicSiteApi          = ()   => api.get('/public/website')
export const publicAnnouncementsApi = ()   => api.get('/public/website/announcements')
export const publicGalleryApi       = ()   => api.get('/public/website/gallery')
export const publicAdmissionsApi    = ()   => api.get('/public/website/admissions')

// Portal → Website (Super Admin, School Admin; page text Super Admin only)
export const announcementsApi       = ()         => api.get('/website/announcements')
export const createAnnouncementApi  = (body)     => api.post('/website/announcements', body)
export const updateAnnouncementApi  = (id, body) => api.patch(`/website/announcements/${id}`, body)
export const deleteAnnouncementApi  = (id)       => api.delete(`/website/announcements/${id}`)

export const galleryApi      = ()         => api.get('/website/gallery')
export const addPhotosApi    = (form)     => api.post('/website/gallery', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 })
export const updatePhotoApi  = (id, body) => api.patch(`/website/gallery/${id}`, body)
export const renameAlbumApi  = (body)     => api.post('/website/gallery/rename-album', body)
export const deletePhotoApi  = (id)       => api.delete(`/website/gallery/${id}`)

export const contentApi             = ()              => api.get('/website/content')
export const saveSectionApi         = (section, data) => api.put(`/website/content/${section}`, { data })
export const savePrincipalPhotoApi  = (form)          => api.post('/website/content/principal/photo', form, { headers: { 'Content-Type': 'multipart/form-data' } })
export const removePrincipalPhotoApi = ()             => api.delete('/website/content/principal/photo')
