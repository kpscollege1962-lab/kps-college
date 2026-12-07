import { handleApiCall } from '@/lib/apiUtils'
import {
  getMyAccountApi, getMyProfileApi, updateMyContactApi, updateMyStaffDetailsApi, updateMyPhotoApi, changeMyPasswordApi, saveMyAppearanceApi,
} from '../api/account.api'

export const getMyAccountService = () =>
  handleApiCall(() => getMyAccountApi(), 'Failed to load your account')

export const getMyProfileService = () =>
  handleApiCall(() => getMyProfileApi(), 'Failed to load your profile')

export const updateMyContactService = (data) =>
  handleApiCall(() => updateMyContactApi(data), 'Failed to save your contact details')

// staff only: their own personal / contact / qualification details
export const updateMyStaffDetailsService = (data) =>
  handleApiCall(() => updateMyStaffDetailsApi(data), 'Failed to save your details')

export const updateMyPhotoService = (formData) =>
  handleApiCall(() => updateMyPhotoApi(formData), 'Failed to upload your photo')

export const changeMyPasswordService = (data) =>
  handleApiCall(() => changeMyPasswordApi(data), 'Failed to change your password')

// Settings → Appearance, saved on the person's own account
export const saveMyAppearanceService = (data) =>
  handleApiCall(() => saveMyAppearanceApi(data), 'Could not save your appearance')
