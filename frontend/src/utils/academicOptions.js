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
