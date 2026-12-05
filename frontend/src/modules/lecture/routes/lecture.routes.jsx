import CourseContentPage from '../pages/CourseContentPage'
import MaterialViewerPage from '../pages/MaterialViewerPage'
import LectureHomePage from '../pages/LectureHomePage'
import WhiteboardPage from '../pages/WhiteboardPage'
import MyCourseContentPage from '../pages/MyCourseContentPage'
import SyllabusPage from '../pages/SyllabusPage'
import MySyllabusPage from '../pages/MySyllabusPage'

// /portal/course-content
export const courseContentRoutes = [
  { index: true, element: <CourseContentPage /> },
  { path: ':materialId', element: <MaterialViewerPage /> },
]

// /portal/lecture
export const lectureRoutes = [
  { index: true, element: <LectureHomePage /> },
  { path: 'board/:boardId', element: <WhiteboardPage /> },
]

// /portal/my-course-content (students)
export const myCourseContentRoutes = [
  { index: true, element: <MyCourseContentPage /> },
  { path: ':materialId', element: <MyCourseContentPage /> },
]

// /portal/syllabus (Lecture → Syllabus: yearly plan per class + subject)
export const syllabusRoutes = [
  { index: true, element: <SyllabusPage /> },
]

// /portal/my-syllabus (students)
export const mySyllabusRoutes = [
  { index: true, element: <MySyllabusPage /> },
]
