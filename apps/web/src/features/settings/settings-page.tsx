import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  type PersonDetails,
  type SignInDetails,
} from "@document-vault/contract";
import { Alert, Button, ConfirmButton, SwitchField, TextField } from "@document-vault/ui";
import { ORPCError } from "@orpc/client";
import { createMemo, createSignal, For, Loading, Show, useContext } from "solid-js";
import { errorMessage } from "../../lib/errors";
import { createFormSubmit, text } from "../../lib/form";
import { SessionContext, signedInMember } from "../../lib/session";
import { createPeople, type PeopleActions } from "./settings.data";
import styles from "./settings-page.module.css";

/** Settings, for the admin. Today it holds the People list. */
export function SettingsPage() {
  const { session } = useContext(SessionContext);
  const me = createMemo(() => signedInMember(session()));

  return (
    <main class={styles.page}>
      <h1 class={styles.title}>Settings</h1>
      <Show when={me()?.role === "admin"} fallback={<p>Only the admin can change settings.</p>}>
        <People myId={me()?.id ?? ""} />
      </Show>
    </main>
  );
}

function People(props: { myId: string }) {
  const { reload } = useContext(SessionContext);
  const { people, ...changes } = createPeople();
  const actions: PeopleActions = {
    ...changes,
    // The header shows the admin's own name, so renaming themselves reloads it.
    rename: async (id, name) => {
      await changes.rename(id, name);
      if (id === props.myId) await reload();
    },
  };

  return (
    <section class={styles.section} aria-labelledby="people-title">
      <div class={styles.sectionHeading}>
        <h2 id="people-title" class={styles.sectionTitle}>
          People
        </h2>
        <p class={styles.muted}>
          Documents belong to the people here. Some of them can also sign in, with an email and a password you
          give them, and see every document.
        </p>
      </div>
      <Loading fallback={<p class={styles.muted}>Loading people…</p>}>
        <ul class={styles.list} aria-label="People">
          <For each={people()} keyed={(person) => person.id}>
            {(person) => <PersonRow person={person()} isMe={person().id === props.myId} actions={actions} />}
          </For>
        </ul>
      </Loading>
      <AddPersonForm onAdd={actions.add} />
    </section>
  );
}

type Panel = "rename" | "password" | "sign-in";

function PersonRow(props: { person: PersonDetails; isMe: boolean; actions: PeopleActions }) {
  const [panel, setPanel] = createSignal<Panel>();
  const [done, setDone] = createSignal<string>();
  const name = () => props.person.name;
  const isAdmin = () => props.person.signIn?.role === "admin";

  function toggle(next: Panel) {
    setDone(undefined);
    setPanel((open) => (open === next ? undefined : next));
  }

  function finish(message?: string) {
    setPanel(undefined);
    setDone(message);
  }

  /** Runs a change from a question dialog, which shows the message if it fails. */
  async function confirmed(change: () => Promise<unknown>) {
    try {
      await change();
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }

  return (
    <li class={styles.person}>
      <div class={styles.personLine}>
        <div class={styles.who}>
          <span class={styles.name}>
            {name()}
            <Show when={isAdmin()}>
              <span class={styles.badge}>Admin</span>
            </Show>
          </span>
          <span class={styles.muted}>{props.person.signIn?.email ?? "Cannot sign in"}</span>
        </div>
        <div class={styles.actions}>
          <Button aria-label={`Rename ${name()}`} onClick={() => toggle("rename")}>
            Rename
          </Button>
          <Show
            when={props.person.signIn}
            fallback={
              <Button aria-label={`Let ${name()} sign in`} onClick={() => toggle("sign-in")}>
                Let sign in
              </Button>
            }
          >
            <Button aria-label={`Set a new password for ${name()}`} onClick={() => toggle("password")}>
              Set password
            </Button>
          </Show>
          <Show when={!isAdmin()}>
            <Show when={props.person.signIn}>
              <ConfirmButton
                aria-label={`Stop ${name()} signing in`}
                title={`Stop ${name()} signing in?`}
                description={`${name()} is signed out everywhere, and stays in the vault with every document.`}
                confirmLabel="Stop sign-in"
                pendingLabel="Stopping"
                onConfirm={() => confirmed(() => props.actions.stopSignIn(props.person.id))}
              >
                Stop sign-in
              </ConfirmButton>
            </Show>
            <ConfirmButton
              aria-label={`Remove ${name()}`}
              title={`Remove ${name()}?`}
              description="Only someone without documents can be removed. If they can sign in, that ends too."
              confirmLabel="Remove"
              pendingLabel="Removing"
              onConfirm={() => confirmed(() => props.actions.remove(props.person.id))}
            >
              Remove
            </ConfirmButton>
          </Show>
        </div>
      </div>
      <Show when={panel() === "rename"}>
        <RenameForm
          name={name()}
          onRename={(next) => props.actions.rename(props.person.id, next)}
          onDone={() => finish()}
          onCancel={() => setPanel(undefined)}
        />
      </Show>
      <Show when={panel() === "password"}>
        <PasswordForm
          name={name()}
          isMe={props.isMe}
          onSave={(password) => props.actions.setPassword(props.person.id, password)}
          onDone={() => finish(`Password changed for ${name()}.`)}
          onCancel={() => setPanel(undefined)}
        />
      </Show>
      <Show when={panel() === "sign-in"}>
        <SignInForm
          name={name()}
          onAllow={(signIn) => props.actions.allowSignIn(props.person.id, signIn)}
          onDone={() => finish(`${name()} can now sign in.`)}
          onCancel={() => setPanel(undefined)}
        />
      </Show>
      <Show when={done()}>{(message) => <Alert tone="success">{message()}</Alert>}</Show>
    </li>
  );
}

function RenameForm(props: {
  name: string;
  onRename: (name: string) => Promise<unknown>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [nameTaken, setNameTaken] = createSignal<string>();
  const submit = createFormSubmit(async (data) => {
    try {
      await props.onRename(text(data, "name"));
    } catch (error) {
      if (codeOf(error) !== "CONFLICT") throw error;
      setNameTaken(errorMessage(error));
      return;
    }
    props.onDone();
  });

  return (
    <form class={styles.panel} onSubmit={submit.onSubmit} aria-label={`Rename ${props.name}`}>
      <NameField value={props.name} error={nameTaken()} onInput={() => setNameTaken(undefined)} />
      <FormEnd
        error={submit.error()}
        pending={submit.pending()}
        label="Save name"
        onCancel={props.onCancel}
      />
    </form>
  );
}

function PasswordForm(props: {
  name: string;
  isMe: boolean;
  onSave: (password: string) => Promise<unknown>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const submit = createFormSubmit(async (data) => {
    await props.onSave(text(data, "password"));
    props.onDone();
  });

  return (
    <form class={styles.panel} onSubmit={submit.onSubmit}>
      <TextField
        label={`New password for ${props.name}`}
        name="password"
        type="password"
        autocomplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={MAX_PASSWORD_LENGTH}
        description={
          props.isMe
            ? "Your other devices are signed out."
            : "They are signed out everywhere and sign in again with this password."
        }
      />
      <FormEnd
        error={submit.error()}
        pending={submit.pending()}
        label="Save password"
        onCancel={props.onCancel}
      />
    </form>
  );
}

function SignInForm(props: {
  name: string;
  onAllow: (signIn: SignInDetails) => Promise<unknown>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [emailTaken, setEmailTaken] = createSignal<string>();
  const submit = createFormSubmit(async (data) => {
    try {
      await props.onAllow(signInOf(data));
    } catch (error) {
      if (codeOf(error) !== "EMAIL_TAKEN") throw error;
      setEmailTaken(errorMessage(error));
      return;
    }
    props.onDone();
  });

  return (
    <form class={styles.panel} onSubmit={submit.onSubmit} aria-label={`Let ${props.name} sign in`}>
      <SignInFields emailError={emailTaken()} onEmailInput={() => setEmailTaken(undefined)} />
      <FormEnd
        error={submit.error()}
        pending={submit.pending()}
        label="Allow sign-in"
        onCancel={props.onCancel}
      />
    </form>
  );
}

function AddPersonForm(props: {
  onAdd: (input: { name: string; signIn?: SignInDetails }) => Promise<unknown>;
}) {
  const [canSignIn, setCanSignIn] = createSignal(false);
  const [nameTaken, setNameTaken] = createSignal<string>();
  const [emailTaken, setEmailTaken] = createSignal<string>();
  const [added, setAdded] = createSignal<string>();
  const submit = createFormSubmit(async (data, form) => {
    setAdded(undefined);
    const name = text(data, "name").trim();
    try {
      await props.onAdd(canSignIn() ? { name, signIn: signInOf(data) } : { name });
    } catch (error) {
      if (codeOf(error) === "CONFLICT") setNameTaken(errorMessage(error));
      else if (codeOf(error) === "EMAIL_TAKEN") setEmailTaken(errorMessage(error));
      else throw error;
      return;
    }
    form.reset();
    setAdded(canSignIn() ? `${name} can now sign in.` : `${name} is now in the vault.`);
    setCanSignIn(false);
  });

  return (
    <form class={styles.addForm} onSubmit={submit.onSubmit} aria-labelledby="add-person-title">
      <h3 id="add-person-title" class={styles.formTitle}>
        Add a person
      </h3>
      <NameField error={nameTaken()} onInput={() => setNameTaken(undefined)} />
      <SwitchField label="Can sign in" checked={canSignIn()} onChange={setCanSignIn} />
      <Show when={canSignIn()}>
        <SignInFields emailError={emailTaken()} onEmailInput={() => setEmailTaken(undefined)} />
      </Show>
      <Show when={submit.error()}>{(message) => <Alert>{message()}</Alert>}</Show>
      <Show when={added()}>{(message) => <Alert tone="success">{message()}</Alert>}</Show>
      <div class={styles.actions}>
        <Button type="submit" variant="primary" pending={submit.pending()} pendingLabel="Adding">
          Add person
        </Button>
      </div>
    </form>
  );
}

function NameField(props: { value?: string; error: string | undefined; onInput: () => void }) {
  return (
    <TextField
      label="Name"
      name="name"
      autocomplete="off"
      required
      maxLength={60}
      value={props.value}
      error={props.error}
      onInput={props.onInput}
    />
  );
}

function SignInFields(props: { emailError: string | undefined; onEmailInput: () => void }) {
  return (
    <>
      <TextField
        label="Email"
        name="email"
        type="email"
        autocomplete="off"
        required
        maxLength={254}
        error={props.emailError}
        onInput={props.onEmailInput}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autocomplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={MAX_PASSWORD_LENGTH}
        description={`At least ${MIN_PASSWORD_LENGTH} characters. Give it to them in person; the vault sends no email.`}
      />
    </>
  );
}

/** The error line and buttons at the end of a form that opens inside a row. */
function FormEnd(props: {
  error: string | undefined;
  pending: boolean;
  label: string;
  onCancel: () => void;
}) {
  return (
    <>
      <Show when={props.error}>{(message) => <Alert>{message()}</Alert>}</Show>
      <div class={styles.actions}>
        <Button type="submit" variant="primary" pending={props.pending} pendingLabel="Saving">
          {props.label}
        </Button>
        <Button onClick={props.onCancel}>Cancel</Button>
      </div>
    </>
  );
}

function signInOf(data: FormData): SignInDetails {
  return { email: text(data, "email"), password: text(data, "password") };
}

function codeOf(error: unknown): string | undefined {
  return error instanceof ORPCError ? error.code : undefined;
}
