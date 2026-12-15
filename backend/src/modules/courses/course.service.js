import Course from './course.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';

export const listActiveCourses = async () => {
  return Course.find({ isActive: true });
};

export const createOrReactivateCourse = async ({ name, description }) => {
  const courseExists = await Course.findOne({ name });
  if (courseExists) {
    if (!courseExists.isActive) {
      courseExists.isActive = true;
      await courseExists.save();
      return { course: courseExists, statusCode: 200 };
    }
    throw new ServiceError(400, 'Course already exists');
  }

  const course = await Course.create({ name, description });
  return { course, statusCode: 201 };
};

export const deactivateCourseById = async (courseId) => {
  const course = await Course.findById(courseId);
  if (!course) {
    throw new ServiceError(404, 'Course not found');
  }

  course.isActive = false;
  await course.save();
};
