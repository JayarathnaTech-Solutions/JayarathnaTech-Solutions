/** Someone signed in on this browser. Holds no password or token. */
export interface ISavedAccount {
  /** Name of the Firebase app that keeps their sign-in; empty for the default one. */
  slot: string
  email: string
  name: string
}
