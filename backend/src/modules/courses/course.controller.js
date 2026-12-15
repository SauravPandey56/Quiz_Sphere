import {
  listActiveCourses,
  createOrReactivateCourse,
  deactivateCourseById
} from './course.service.js';

export const getCourses = async (req, res) => {
  try {
    const courses = await listActiveCourses();
    res.json(courses);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const createCourse = async (req, res) => {
  try {
    const { course, statusCode } = await createOrReactivateCourse(req.body);
    res.status(statusCode).json(course);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const deactivateCourse = async (req, res) => {
  try {
    await deactivateCourseById(req.params.id);
    res.json({ message: 'Course deactivated successfully' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
