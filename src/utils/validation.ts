const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*\d)(?=.*[@#$%^&+=!._\-*?]).{8,}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(name: string): string | null {
  if (!name || name.trim().length < 2) {
    return 'Please enter your full name (at least 2 characters).';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  if (!email || !email.trim()) {
    return 'Email is required.';
  }
  if (!EMAIL_PATTERN.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) {
    return 'Password is required.';
  }
  if (!PASSWORD_PATTERN.test(password)) {
    return 'Use 8+ chars with 1 uppercase, 1 number, and 1 special character.';
  }
  return null;
}

export function validateConfirmPassword(password: string, confirm: string): string | null {
  if (!confirm || confirm !== password) {
    return 'Passwords do not match.';
  }
  return null;
}
