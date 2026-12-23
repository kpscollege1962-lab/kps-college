import { handleApiCall } from '@/lib/apiUtils'
import { listMyFeeChallansApi, myFeeCardApi } from '../api/myFees.api'

export const listMyFeeChallansService = () =>
  handleApiCall(() => listMyFeeChallansApi(), 'Failed to fetch your fee challans')
export const myFeeCardService = () =>
  handleApiCall(() => myFeeCardApi(), 'Failed to load your fee card')
