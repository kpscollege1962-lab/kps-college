import api from '@/lib/api'

export const listMyFeeChallansApi = () => api.get('/me/fee-challans')
export const myFeeCardApi = () => api.get('/me/fee-challans/fee-card')
