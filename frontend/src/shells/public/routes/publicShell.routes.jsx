import PublicLayout from '@/modules/website/public/PublicLayout'
import HomeRoute from '@/modules/website/public/HomeRoute'
import AboutPage from '@/modules/website/public/pages/AboutPage'
import AdmissionsPage from '@/modules/website/public/pages/AdmissionsPage'
import GalleryPage from '@/modules/website/public/pages/GalleryPage'
import AnnouncementsPage from '@/modules/website/public/pages/AnnouncementsPage'
import ContactPage from '@/modules/website/public/pages/ContactPage'
import VerifyPage from '@/modules/cards/pages/VerifyPage'

// The school's public website (no sign-in). Its text, announcements and pictures are managed in
// the portal: Sidebar → Website.
export const publicShellRoutes = {
  path: '/',
  element: <PublicLayout />,
  children: [
    { index: true, element: <HomeRoute /> },
    { path: 'about', element: <AboutPage /> },
    { path: 'admissions', element: <AdmissionsPage /> },
    { path: 'gallery', element: <GalleryPage /> },
    { path: 'announcements', element: <AnnouncementsPage /> },
    { path: 'contact', element: <ContactPage /> },
    { path: 'verify', element: <VerifyPage /> },        // card / certificate QR check
    { path: 'verify/:code', element: <VerifyPage /> },
  ],
}
