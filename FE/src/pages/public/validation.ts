export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const USERNAME_RE = /^[A-Za-z0-9_.-]+$/;

export interface PasswordRule {
  id: string;
  label: string;
  test: (pw: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  { id: "length", label: "At least 8 characters", test: (pw) => pw.length >= 8 },
  { id: "letter", label: "Contains a letter", test: (pw) => /[A-Za-z]/.test(pw) },
  { id: "number", label: "Contains a number", test: (pw) => /\d/.test(pw) },
];
