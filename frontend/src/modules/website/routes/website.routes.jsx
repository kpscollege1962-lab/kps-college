import { Navigate } from 'react-router'
import WebsiteLayout from '../components/WebsiteLayout'
import WebsiteGalleryPage from '../pages/WebsiteGalleryPage'
import WebsiteContentPage from '../pages/WebsiteContentPage'

// /portal/website (Sidebar → Website): gallery, page content. Announcements live on the ONE
// Announcements page (/portal/announcements, website + portal together); the old address goes there.
export const websiteRoutes = [
  {
    element: <WebsiteLayout />,
    children: [
      { index: true, element: <Navigate to="gallery" replace /> },
      { path: 'announcements', element: <Navigate to="/portal/announcements?tab=website" replace /> },
      { path: 'gallery', element: <WebsiteGalleryPage /> },
      { path: 'content', element: <WebsiteContentPage /> },
    ],
  },
]
