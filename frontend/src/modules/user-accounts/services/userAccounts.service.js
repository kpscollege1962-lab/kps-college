import { handleApiCall } from '@/lib/apiUtils'
import { listAccountsApi, setAccountActiveApi } from '../api/userAccounts.api'

export const listAccountsService = (params) => handleApiCall(() => listAccountsApi(params), 'Could not load the accounts')
export const setAccountActiveService = (userId, isActive) => handleApiCall(() => setAccountActiveApi(userId, isActive), 'Could not change the account')
