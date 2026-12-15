export const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+~`|}{[\]:;?><,./=\-]).{8,}$/;

export const PASSWORD_MESSAGE =
  'Password must be at least 8 characters long, and include a lowercase letter, uppercase letter, number, and special symbol.';

export const validatePassword = (password) =>
  typeof password === 'string' && PASSWORD_REGEX.test(password);
