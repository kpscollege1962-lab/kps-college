import CardsLayout from '../components/CardsLayout'
import TemplatesPage from '../pages/TemplatesPage'
import DesignerPage from '../pages/DesignerPage'
import IssuePage from '../pages/IssuePage'
import IssuedPage from '../pages/IssuedPage'
import IssueDetailPage from '../pages/IssueDetailPage'
import PrintoutsPage from '../pages/PrintoutsPage'
import DocumentPrintPage from '../pages/DocumentPrintPage'

// /portal/cards (Cards & certificates): Templates, the designer, Issue cards, Issued, Printouts.
// Own cards: /portal/my-cards (MyCardsPage); the public QR check: /verify/:code (VerifyPage).
export const cardsRoutes = [
  {
    element: <CardsLayout />,
    children: [
      { index: true, element: <TemplatesPage /> },
      { path: 'templates/:templateId', element: <DesignerPage /> },
      { path: 'issue', element: <IssuePage /> },
      { path: 'issued', element: <IssuedPage /> },
      { path: 'issued/:issueId', element: <IssueDetailPage /> },
      { path: 'printouts', element: <PrintoutsPage /> },
      { path: 'printouts/documents/:templateId', element: <DocumentPrintPage /> },
    ],
  },
]
