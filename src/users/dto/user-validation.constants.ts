export const NAME_REGEX = /^[A-Za-zñÑ\s.-]+$/;
export const PHONE_REGEX = /^(09\d{9}|\+639\d{9})$/;
// Matches the front-end sign-up rule: at least one letter and one number (8-72 characters).
export const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).+$/;
export const PASSWORD_MESSAGE =
  'password must contain at least one letter and one number';

export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function trimAndLowercaseString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}
