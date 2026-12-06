import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/website.api'

export const publicSiteService          = () => handleApiCall(() => a.publicSiteApi(), 'The school website could not be loaded')
export const publicAnnouncementsService = () => handleApiCall(() => a.publicAnnouncementsApi(), 'Announcements could not be loaded')
export const publicGalleryService       = () => handleApiCall(() => a.publicGalleryApi(), 'The gallery could not be loaded')
export const publicAdmissionsService    = () => handleApiCall(() => a.publicAdmissionsApi(), 'Admissions could not be loaded')

export const announcementsService      = ()         => handleApiCall(() => a.announcementsApi(), 'Failed to load announcements')
export const createAnnouncementService = (body)     => handleApiCall(() => a.createAnnouncementApi(body), 'Failed to add the announcement')
export const updateAnnouncementService = (id, body) => handleApiCall(() => a.updateAnnouncementApi(id, body), 'Failed to save the announcement')
export const deleteAnnouncementService = (id)       => handleApiCall(() => a.deleteAnnouncementApi(id), 'Failed to remove the announcement')

export const galleryService     = ()         => handleApiCall(() => a.galleryApi(), 'Failed to load the gallery')
export const updatePhotoService = (id, body) => handleApiCall(() => a.updatePhotoApi(id, body), 'Failed to save the picture')
export const renameAlbumService = (body)     => handleApiCall(() => a.renameAlbumApi(body), 'Failed to rename the album')
export const deletePhotoService = (id)       => handleApiCall(() => a.deletePhotoApi(id), 'Failed to remove the picture')
export const addPhotosService = ({ files, album, caption, campusId, isFeatured }) => {
  const form = new FormData()
  for (const f of files) form.append('photos', f)
  form.append('album', album ?? '')
  form.append('caption', caption ?? '')
  if (campusId) form.append('campusId', String(campusId))
  form.append('isFeatured', isFeatured ? 'true' : 'false')
  return handleApiCall(() => a.addPhotosApi(form), 'Failed to upload the pictures')
}

export const contentService     = ()              => handleApiCall(() => a.contentApi(), 'Failed to load the website text')
export const saveSectionService = (section, data) => handleApiCall(() => a.saveSectionApi(section, data), 'Failed to save')
export const savePrincipalPhotoService = (file) => {
  const form = new FormData()
  form.append('photo', file)
  return handleApiCall(() => a.savePrincipalPhotoApi(form), 'Failed to save the photo')
}
export const removePrincipalPhotoService = () => handleApiCall(() => a.removePrincipalPhotoApi(), 'Failed to remove the photo')
