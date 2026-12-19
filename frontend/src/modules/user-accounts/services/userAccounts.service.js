import { handleApiCall } from '@/lib/apiUtils'
import {
  listAccountsApi, listCampusAccountsApi, setAccountActiveApi, roleOptionsApi, setUsernameApi, resetPasswordApi, addRoleApi, removeRoleApi,
  removeGlobalRoleApi, createAccountApi, saveAccountPhotoApi, removeAccountPhotoApi,
} from '../api/userAccounts.api'

export const listAccountsService = (params) => handleApiCall(() => listAccountsApi(params), 'Could not load the accounts')
export const listCampusAccountsService = (campusId, params) => handleApiCall(() => listCampusAccountsApi(campusId, params), 'Could not load the accounts')
export const setAccountActiveService = (userId, isActive, scope) => handleApiCall(() => setAccountActiveApi(userId, isActive, scope), 'Could not change the account')

// validator messages read better than the generic one
const withFields = async (fn, fallback) => {
  const r = await handleApiCall(fn, fallback)
  const fe = r.data?.errors?.fieldErrors
  return !r.success && fe && Object.keys(fe).length ? { ...r, message: Object.values(fe).join(' • ') } : r
}
export const roleOptionsService   = (scope)                 => handleApiCall(() => roleOptionsApi(scope), 'Could not load the roles')
export const setUsernameService   = (userId, username, scope) => withFields(() => setUsernameApi(userId, username, scope), 'Could not change the username')
export const resetPasswordService = (userId, data, scope)   => withFields(() => resetPasswordApi(userId, data, scope), 'Could not change the password')
export const addRoleService       = (userId, data, scope)   => withFields(() => addRoleApi(userId, data, scope), 'Could not give the role')
export const removeRoleService    = (userId, assignmentId, scope) => handleApiCall(() => removeRoleApi(userId, assignmentId, scope), 'Could not remove the role')
export const removeGlobalRoleService = (userId, assignmentId) => handleApiCall(() => removeGlobalRoleApi(userId, assignmentId), 'Could not remove the role')
export const createAccountService = (data, scope)           => withFields(() => createAccountApi(data, scope), 'Could not create the account')

// photo of the account (a staff member / student behind it gets it on their record too)
export const saveAccountPhotoService = (userId, file, scope) => {
  const fd = new FormData()
  fd.append('photo', file)
  return handleApiCall(() => saveAccountPhotoApi(userId, fd, scope), 'Could not save the photo')
}
export const removeAccountPhotoService = (userId, scope) => handleApiCall(() => removeAccountPhotoApi(userId, scope), 'Could not remove the photo')
