/** Offered until an admin configures the lists under Configuration. */
const DEFAULT_OPTIONS = {
  campus: ['GEU DEHRADUN', 'GEHU DEHRADUN', 'GEHU haldwani', 'GEHU bihmtal'],
  branch: ['CSE', 'mechanical', 'civil', 'electrical', 'ECE', 'chemical'],
  section: ['A', 'B', 'C', 'D'],
};

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

/** Choices for 'campus' | 'branch' | 'section' from the admin settings, or the defaults. */
export const academicOptions = (settings, type) => {
  const configured = settings.filter((s) => s.type === type).map((s) => s.value);
  return configured.length > 0 ? configured : DEFAULT_OPTIONS[type];
};

/**
 * Ensures /api/courses responses are a clean array of selectable course objects.
 * Protects the registration dropdown if the API returns an unexpected payload
 * (for example, an HTML error page or malformed object).
 */
export const normalizeCourses = (payload) => {
  if (!Array.isArray(payload)) return [];
  return payload.filter(
    (course) =>
      course &&
      typeof course === 'object' &&
      typeof course._id === 'string' &&
      course._id.trim() !== '' &&
      typeof course.name === 'string' &&
      course.name.trim() !== ''
  );
};

/**
 * Returns the UI status and validation message for the registration course select.
 */
export const getCourseFieldState = ({ loading, error, courses, selectedCourse }) => {
  if (loading) {
    return { disabled: true, placeholder: 'Loading courses…', message: null, canRetry: false };
  }
  if (error) {
    return { disabled: true, placeholder: 'Unable to load courses', message: error, canRetry: true };
  }
  if (!Array.isArray(courses) || courses.length === 0) {
    return {
      disabled: true,
      placeholder: 'No courses available',
      message: 'No courses are available right now. Please contact your administrator or try again.',
      canRetry: true,
    };
  }
  const hasSelected = courses.some((c) => c._id === selectedCourse);
  return {
    disabled: false,
    placeholder: 'Choose your course',
    message: null,
    canRetry: false,
    hasSelected,
  };
};
