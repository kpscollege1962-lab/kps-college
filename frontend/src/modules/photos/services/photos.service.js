import { handleApiCall } from '@/lib/apiUtils'
import * as a from '../api/photos.api'

export const photosService = (campusId, params) => handleApiCall(() => a.photosApi(campusId, params), 'Could not load the photos')

// the dialog sends a JPG with the background already made white
export const savePhotoService = (campusId, kind, id, file) => {
  const fd = new FormData()
  fd.append('photo', file)
  return handleApiCall(() => a.savePhotoApi(campusId, kind, id, fd), 'Could not save the photo')
}
export const removePhotoService = (campusId, kind, id) => handleApiCall(() => a.removePhotoApi(campusId, kind, id), 'Could not remove the photo')
