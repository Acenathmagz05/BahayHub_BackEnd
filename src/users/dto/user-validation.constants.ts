export const NAME_REGEX = /^[A-Za-zñÑ\s.-]+$/;
export const PHONE_REGEX = /^(09\d{9}|\+639\d{9})$/;
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function trimAndLowercaseString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}
