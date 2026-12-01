import { TextField } from "@document-vault/ui";
import { useSearchParams } from "@solidjs/router";
import { Match, Switch, useContext } from "solid-js";
import { text } from "../../lib/form";
import { Redirect, safeNextPath } from "../../lib/redirect";
import { SessionContext } from "../../lib/session";
import { signIn, signInProblem } from "./auth.data";
import { AuthLayout, createAuthForm } from "./auth-layout";

/** Email and password. Once signed in, the person returns to the page they asked for. */
export function SignInPage() {
  const { session } = useContext(SessionContext);
  const [search] = useSearchParams();

  return (
    <Switch fallback={<SignInForm />}>
      <Match when={session().status === "needs-setup"}>
        <Redirect to="/setup" />
      </Match>
      <Match when={session().status === "signed-in"}>
        <Redirect to={safeNextPath(search.next)} />
      </Match>
    </Switch>
  );
}

function SignInForm() {
  const { reload } = useContext(SessionContext);
  const form = createAuthForm({
    check: (data) => {
      if (!text(data, "email").trim()) return { field: "email", message: "Enter the email of your account." };
      if (!text(data, "password")) return { field: "password", message: "Enter your password." };
      return undefined;
    },
    send: async (data) => {
      const result = await signIn(text(data, "email").trim(), text(data, "password"));
      if (!result.ok) return signInProblem(result);
      await reload();
      return undefined;
    },
  });

  return (
    <AuthLayout
      title="Sign in"
      form={form}
      submitLabel="Sign in"
      pendingLabel="Signing in"
      note="Forgot it? The admin can set a new one."
    >
      <TextField
        label="Email"
        name="email"
        type="email"
        autocomplete="email"
        invalid={form.invalid("email")}
        onInput={form.clear}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autocomplete="current-password"
        invalid={form.invalid("password")}
        onInput={form.clear}
      />
    </AuthLayout>
  );
}
