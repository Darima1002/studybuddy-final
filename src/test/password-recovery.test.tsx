import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { resetPasswordForEmail, getUser, updateUser, signOut, onAuthStateChange } = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { resetPasswordForEmail, getUser, updateUser, signOut, onAuthStateChange } },
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => createElement("a", null, children),
}));
import { Route as AuthRoute } from "@/routes/auth";
import { Route as ResetRoute } from "@/routes/reset-password";

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = "";
  onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  getUser.mockResolvedValue({ data: { user: { id: "disposable-test" } }, error: null });
  resetPasswordForEmail.mockResolvedValue({ error: null });
  updateUser.mockResolvedValue({ error: null });
  signOut.mockResolvedValue({ error: null });
});
afterEach(cleanup);

function openForgotPassword() {
  render(createElement(AuthRoute.options.component as ComponentType));
  fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
}
async function openRecoveryForm() {
  window.location.hash = "type=recovery";
  render(createElement(ResetRoute.options.component as ComponentType));
  await screen.findByLabelText("New password");
}
function submitPasswords(password: string, confirmation: string) {
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: confirmation } });
  fireEvent.click(screen.getByRole("button", { name: "Save new password" }));
}

describe("password recovery", () => {
  it("sends the reset email with the same-origin public reset destination", async () => {
    openForgotPassword();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "student@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await screen.findByRole("status");
    expect(resetPasswordForEmail).toHaveBeenCalledWith("student@example.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  });

  it("does not send a reset email for an invalid address", () => {
    openForgotPassword();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("permits retry after an email delivery error", async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { message: "Please try later" } });
    openForgotPassword();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "student@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Send reset link" })).not.toBeDisabled();
  });

  it("does not allow an ordinary signed-in session to use the recovery form", () => {
    render(createElement(ResetRoute.options.component as ComponentType));
    expect(getUser).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("rejects an expired recovery session", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "Expired" } });
    window.location.hash = "type=recovery";
    render(createElement(ResetRoute.options.component as ComponentType));
    await screen.findByRole("alert");
    expect(screen.queryByLabelText("New password")).toBeNull();
  });

  it("updates the password without requiring the forgotten password and ends the session", async () => {
    await openRecoveryForm();
    submitPasswords("New-test-password-42", "New-test-password-42");
    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
    expect(updateUser).toHaveBeenCalledWith({ password: "New-test-password-42" });
  });

  it("does not update mismatching passwords", async () => {
    await openRecoveryForm();
    submitPasswords("New-test-password-42", "Different-password-42");
    expect(updateUser).not.toHaveBeenCalled();
  });
});