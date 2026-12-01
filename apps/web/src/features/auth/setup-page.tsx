import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@document-vault/contract";
import { TextField } from "@document-vault/ui";
import { Match, Switch, useContext } from "solid-js";
import { text } from "../../lib/form";
import { Redirect } from "../../lib/redirect";
import { SessionContext } from "../../lib/session";
import { createAdminAndSignIn } from "./auth.data";
import { AuthLayout, createAuthForm, EMAIL } from "./auth-layout";

/** First run: creates the admin account. Once a vault has its admin, this page sends people on. */
export function SetupPage() {
  const { session } = useContext(SessionContext);

  return (
    <Switch fallback={<SetupForm />}>
      <Match when={session().status === "signed-in"}>
        <Redirect to="/" />
      </Match>
      <Match when={session().status === "signed-out"}>
        <Redirect to="/sign-in" />
      </Match>
    </Switch>
  );
}

function SetupForm() {
  const { reload } = useContext(SessionContext);
  const form = createAuthForm({
    check: (data) => {
      if (!text(data, "name").trim()) return { field: "name", message: "Enter your name." };
      if (!EMAIL.test(text(data, "email").trim())) {
        return { field: "email", message: "That does not look like an email address." };
      }
      if (text(data, "password").length < MIN_PASSWORD_LENGTH) {
        return { field: "password", message: `Use ${MIN_PASSWORD_LENGTH} characters or more.` };
      }
      return undefined;
    },
    send: async (data) => {
      await createAdminAndSignIn({
        name: text(data, "name").trim(),
        email: text(data, "email").trim(),
        password: text(data, "password"),
      });
      // Signed in, the page moves on to the library. Should signing in fail, it moves to the sign-in form.
      await reload();
      return undefined;
    },
  });

  return (
    <AuthLayout
      title="Set up your vault"
      form={form}
      submitLabel="Create vault"
      pendingLabel="Creating the vault"
      note="This first account is the admin."
    >
      <TextField
        label="Your name"
        name="name"
        autocomplete="name"
        maxLength={60}
        invalid={form.invalid("name")}
        onInput={form.clear}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autocomplete="email"
        maxLength={254}
        invalid={form.invalid("email")}
        onInput={form.clear}
      />
      <TextField
        label={`Password, ${MIN_PASSWORD_LENGTH} characters or more`}
        name="password"
        type="password"
        autocomplete="new-password"
        maxLength={MAX_PASSWORD_LENGTH}
        invalid={form.invalid("password")}
        onInput={form.clear}
      />
    </AuthLayout>
  );
}
