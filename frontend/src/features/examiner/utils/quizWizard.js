/** Defaults for a new quiz. Empty targeting fields mean "everyone". */
export const EMPTY_QUIZ = {
  title: '',
  description: '',
  course: '',
  isNewCourse: false,
  newCourseName: '',
  duration: 30,
  totalMarks: 100,
  markDistributionType: 'equal',
  allowRetake: false,
  startTime: '',
  endTime: '',
  branch: '',
  semester: '1',
  section: '',
  universityCampus: '',
};

/** The wizard's steps and the fields that can block each one. */
export const WIZARD_STEPS = [
  { title: 'Basics', fields: ['title', 'course', 'newCourseName'] },
  { title: 'Audience', fields: [] },
  { title: 'Timing', fields: ['duration', 'endTime'] },
  { title: 'Marks', fields: ['totalMarks'] },
];

/** Error text per field; an empty object means the quiz can be saved. */
export const quizErrors = (form) => {
  const errors = {};
  if (!form.title.trim()) errors.title = 'Give the quiz a title.';
  if (form.isNewCourse && !form.newCourseName.trim()) errors.newCourseName = 'Enter a name for the new course.';
  if (!form.isNewCourse && !form.course) errors.course = 'Choose a course.';
  if (!(Number(form.duration) > 0)) errors.duration = 'Enter a duration of at least 1 minute.';
  if (form.startTime && form.endTime && new Date(form.startTime) >= new Date(form.endTime)) errors.endTime = 'The end must be after the start.';
  if (!(Number(form.totalMarks) > 0)) errors.totalMarks = 'Enter total marks greater than 0.';
  return errors;
};
