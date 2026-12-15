import type { Pairing } from "../types";

export type AccountField = "username" | "display_name" | "password" | "confirm";
export type AccountForm = Record<AccountField, string>;

export const ACCOUNT_HINTS: Partial<Record<AccountField, string>> = {
  username: "Letters, numbers, or . _ - @. Up to 80 characters.",
  display_name: "Up to 80 characters.",
  password: "At least 12 characters.",
};

export const USERNAME_TAKEN = "That username is unavailable. Choose another.";

const length = (value: string) => Array.from(value).length;

export function accountErrors(form: AccountForm, taken = false): Partial<Record<AccountField, string>> {
  const errors: Partial<Record<AccountField, string>> = {};
  const username = form.username.trim();
  if (taken) errors.username = USERNAME_TAKEN;
  else if (!/^[A-Za-z0-9._@-]*$/.test(username)) errors.username = "Use letters, numbers, or . _ - @ only.";
  else if (length(username) > 80) errors.username = "Use at most 80 characters.";
  if (length(form.display_name.trim()) > 80) errors.display_name = "Use at most 80 characters.";
  if (form.password && length(form.password) < 12) errors.password = "Use at least 12 characters.";
  else if (length(form.password) > 256) errors.password = "Use at most 256 characters.";
  if (form.confirm && form.confirm !== form.password) errors.confirm = "Passwords do not match.";
  return errors;
}

export function accountReady(form: AccountForm, taken = false) {
  return !!form.username.trim() && !!form.password && form.confirm === form.password &&
    Object.keys(accountErrors(form, taken)).length === 0;
}

export function nameError(value: string) {
  const name = value.trim();
  if (!name) return "Enter a name.";
  if (length(name) > 80) return "Use at most 80 characters.";
  return "";
}

export function createAccountLink(value: Pairing) {
  const url = new URL(value.verification_uri_complete ?? value.verification_uri);
  if (!url.searchParams.has("code")) url.searchParams.set("code", value.user_code);
  url.searchParams.set("create", "1");
  return url.toString();
}
