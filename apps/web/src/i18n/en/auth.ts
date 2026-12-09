// English messages: Sign-in and account access.
import type { Messages } from '../ko'

export const authEn = {
  login: {
    tagline: 'Personal finance ledger',
    title: 'Sign in',
    returnNote: 'After you sign in, you go back to the app.',
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    submitting: 'Signing in…',
    or: 'or',
    with: 'Sign in with {name}',
    noMethods: 'No sign-in method is available. Please contact the admin.',
    tooMany: 'Too many sign-in attempts. Try again in a minute.',
    wrong: 'The email or password is incorrect.',
    banned: 'This account is suspended. Please contact the admin.',
    pending: 'Waiting for admin approval.',
    failed: 'Could not sign in. Please try again shortly.',
  },
  auth: {
    password: 'Password',
    SIGNUP_CLOSED:
      'New accounts cannot be created with this sign-in method. Ask the admin for an account.',
    NOT_ALLOWED: 'This user is not allowed. Please contact the admin.',
    PENDING_APPROVAL: 'Waiting for admin approval. Sign in again once you are approved.',
    BANNED_USER: 'This account is suspended. Please contact the admin.',
    account_not_linked:
      'An account with the same email already exists. Sign in to it, then link this login on the account screen.',
    METHOD_DISABLED: 'This sign-in method is not available right now.',
    EMAIL_DOES_NOT_MATCH: 'The email does not match, so it could not be linked.',
    ALREADY_LINKED: 'That account is already linked to another user.',
    state_mismatch: 'The sign-in was interrupted. Please try again.',
    other: 'Could not sign in. Please try again shortly.',
  },
} satisfies Pick<Messages, 'login' | 'auth'>
