export function friendlyAuthError(error: unknown, fallback: string): string {
  console.error('NeuroSync Supabase request failed:', error);

  const message = error instanceof Error ? error.message.toLowerCase() : '';

  if (message.includes('invalid login credentials')) {
    return 'The email or password is incorrect.';
  }
  if (message.includes('email not confirmed')) {
    return 'Confirm your email using the link we sent before signing in.';
  }
  if (message.includes('already registered') || message.includes('already been registered')) {
    return 'An account with this email already exists.';
  }
  if (message.includes('password')) {
    return 'The password was not accepted. Check the password requirements and try again.';
  }
  if (message.includes('fetch') || message.includes('network')) {
    return 'Could not reach NeuroSync. Check your internet connection and try again.';
  }
  if (message.includes('profiles') || message.includes('consents')) {
    return 'Your account details could not be loaded. Please try again or contact support.';
  }

  return fallback;
}
