import { FirebaseError } from 'firebase/app'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../firebase/config'

const WRONG_DETAILS = ['auth/invalid-credential', 'auth/invalid-email', 'auth/user-not-found', 'auth/wrong-password']

/** Signs in with a password login; returns why it failed, or null when it worked. */
export const signInWithPassword = async (email: string, password: string): Promise<string | null> => {
    try {
        await signInWithEmailAndPassword(auth, email.trim(), password)
        return null
    } catch (error) {
        const code = error instanceof FirebaseError ? error.code : ''
        // Doesn't say which of the two is wrong, or it would reveal who has a login.
        if (WRONG_DETAILS.includes(code)) return 'Wrong email or password.'
        if (code === 'auth/too-many-requests') return 'Too many tries. Wait a few minutes and try again.'
        return 'Sign-in failed. Check your connection and try again.'
    }
}
