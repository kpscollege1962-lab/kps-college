import { Navigate } from 'react-router'
import WebsiteLayout from '../components/WebsiteLayout'
import WebsiteAnnouncementsPage from '../pages/WebsiteAnnouncementsPage'
import WebsiteGalleryPage from '../pages/WebsiteGalleryPage'
import WebsiteContentPage from '../pages/WebsiteContentPage'

// /portal/website (Sidebar → Website): announcements, gallery, page content.
export const websiteRoutes = [
  {
    element: <WebsiteLayout />,
    children: [
      { index: true, element: <Navigate to="announcements" replace /> },
      { path: 'announcements', element: <WebsiteAnnouncementsPage /> },
      { path: 'gallery', element: <WebsiteGalleryPage /> },
      { path: 'content', element: <WebsiteContentPage /> },
    ],
  },
]
