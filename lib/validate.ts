// Checks run in the browser before anything is sent. They catch typos and throwaway addresses.
// Proof that someone owns an email comes from Supabase's "Confirm email", not from these.
const EMAIL = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gnail.com": "gmail.com", "gmail.co": "gmail.com", "gmail.con": "gmail.com", "gmaill.com": "gmail.com",
  "hotmial.com": "hotmail.com", "hotmai.com": "hotmail.com", "hotmail.con": "hotmail.com", "yahooo.com": "yahoo.com", "yaho.com": "yahoo.com", "yahoo.con": "yahoo.com",
  "outlok.com": "outlook.com", "outlook.con": "outlook.com", "rediffmial.com": "rediffmail.com",
};
const DISPOSABLE = new Set(["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "temp-mail.org", "yopmail.com", "trashmail.com", "getnada.com", "sharklasers.com", "throwawaymail.com", "maildrop.cc", "dispostable.com", "fakeinbox.com", "mohmal.com", "emailondeck.com"]);
const COMMON = new Set(["password1", "password123", "12345678", "123456789", "qwerty123", "iloveyou1", "abcd1234", "admin123", "welcome1", "letmein123"]);

export const cleanEmail = (s: string) => s.trim().toLowerCase();

export function emailError(raw: string, signup = false): string | null {
  const e = cleanEmail(raw);
  if (!e) return "Enter your email.";
  if (!EMAIL.test(e)) return "That doesn't look like an email address.";
  const [local, domain] = e.split("@");
  if (TYPOS[domain]) return `Did you mean ${local}@${TYPOS[domain]}?`;
  if (signup && DISPOSABLE.has(domain)) return "Use a permanent email address. Temporary inboxes aren't accepted.";
  return null;
}

export function nameError(raw: string): string | null {
  const n = raw.trim().replace(/\s+/g, " ");
  if (n.length < 2) return "Enter your full name.";
  if (n.length > 60) return "That name is too long.";
  if (!/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(n)) return "Use letters only in your name.";
  return null;
}

export function passwordError(pw: string, email = ""): string | null {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Include at least one letter and one number.";
  if (COMMON.has(pw.toLowerCase())) return "That password is too common. Pick something harder to guess.";
  if (email && pw.toLowerCase() === cleanEmail(email)) return "Your password can't be your email.";
  return null;
}

export function strength(pw: string): "weak" | "okay" | "strong" {
  if (passwordError(pw)) return "weak";
  return pw.length >= 12 && /[^A-Za-z0-9]/.test(pw) || pw.length >= 14 ? "strong" : "okay";
}

// Turns the provider's wording into something a person can act on.
export function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) return "Email or password is incorrect.";
  if (/not confirmed/i.test(message)) return "Confirm your email first. Open the link we sent when you signed up.";
  if (/already registered|already exists/i.test(message)) return "An account with this email already exists. Log in instead.";
  if (/error sending|sending (confirmation|recovery|magic|email)|smtp|unexpected_failure/i.test(message)) return "We couldn't send the email just now. Please try again in a few minutes, or continue with Google.";
  if (/rate limit|too many|security purposes/i.test(message)) return "Too many attempts. Wait a few minutes and try again, or continue with Google.";
  if (/same password|different from the old/i.test(message)) return "Choose a password you haven't used before.";
  return message;
}
