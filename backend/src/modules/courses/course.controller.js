import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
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
    sendErrorResponse(res, error);
  }
};

export const createCourse = async (req, res) => {
  try {
    const { course, statusCode } = await createOrReactivateCourse(req.body);
    res.status(statusCode).json(course);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const deactivateCourse = async (req, res) => {
  try {
    await deactivateCourseById(req.params.id);
    res.json({ message: 'Course deactivated successfully' });
  } catch (error) {
    sendErrorResponse(res, error);
  }
};
