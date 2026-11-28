import EntryTestsPage from '../pages/EntryTestsPage'
import EntryTestPage from '../pages/EntryTestPage'

// /portal/entry-tests: the list; /portal/entry-tests/:testId: one test (tabs in ?tab=).
export const entryTestRoutes = [
  { index: true, element: <EntryTestsPage /> },
  { path: ':testId', element: <EntryTestPage /> },
]
