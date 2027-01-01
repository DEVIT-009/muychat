// "Remember me" on the login page. Ticked (also the default for new accounts):
// stay logged in on this device. Not ticked: logged out when the browser closes.
//
// Supabase keeps the login in localStorage, which survives closing the browser.
// So for "not ticked" we also set a cookie without an end date, which the browser
// drops when it closes. Cookie gone on the next visit = forget the login. (Not
// sessionStorage: that would ask for the password again in every new tab.)
const FLAG = 'muychat:forget-on-close'
const COOKIE = 'muychat-browser-open'

// Call just before logging in.
export function setRememberMe(remember: boolean) {
  if (remember) {
    localStorage.removeItem(FLAG)
    document.cookie = `${COOKIE}=; path=/; max-age=0; SameSite=Lax`
  } else {
    localStorage.setItem(FLAG, '1')
    document.cookie = `${COOKIE}=1; path=/; SameSite=Lax`
  }
}

// Call before Supabase reads the saved login.
export function forgetLoginIfBrowserClosed(authStorageKey: string) {
  if (!localStorage.getItem(FLAG)) return
  if (document.cookie.split('; ').includes(`${COOKIE}=1`)) return
  localStorage.removeItem(authStorageKey)
  localStorage.removeItem(FLAG)
}
