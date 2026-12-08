import api from '@/lib/api'

// GET /roles/abilities?campusId=:campusId
// Every role the account holds at that campus (and its global roles), merged into one set of
// rules: the same rules the server enforces. campusId omitted for global accounts (SUPER_ADMIN etc.)
export const fetchAbilitiesApi = (campusId) =>
  api.get('/roles/abilities', {
    params: campusId ? { campusId } : {},
  })
