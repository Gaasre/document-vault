import {
  MAX_PASSWORD_LENGTH,
  type Member,
  MIN_PASSWORD_LENGTH,
  type NewAccount,
} from "@document-vault/contract";
import { Alert, Button, ConfirmButton, TextField } from "@document-vault/ui";
import { ORPCError } from "@orpc/client";
import { createMemo, createSignal, For, Loading, Show, useContext } from "solid-js";
import { errorMessage } from "../../lib/errors";
import { createFormSubmit, text } from "../../lib/form";
import { SessionContext, signedInMember } from "../../lib/session";
import { createMembers } from "./settings.data";
import styles from "./settings-page.module.css";

/** Settings, for the admin. Today it holds the household's accounts. */
export function SettingsPage() {
  const { session } = useContext(SessionContext);
  const me = createMemo(() => signedInMember(session()));

  return (
    <main class={styles.page}>
      <h1 class={styles.title}>Settings</h1>
      <Show when={me()?.role === "admin"} fallback={<p>Only the admin can change settings.</p>}>
        <Members myId={me()?.id ?? ""} />
      </Show>
    </main>
  );
}

function Members(props: { myId: string }) {
  const members = createMembers();

  return (
    <section class={styles.section} aria-labelledby="members-title">
      <div class={styles.sectionHeading}>
        <h2 id="members-title" class={styles.sectionTitle}>
          Household members
        </h2>
        <p class={styles.muted}>
          Everyone here signs in with their email and a password you give them. Removing someone keeps their
          documents in the vault.
        </p>
      </div>
      <Loading fallback={<p class={styles.muted}>Loading members…</p>}>
        <ul class={styles.list}>
          <For each={members.members()} keyed={(member) => member.id}>
            {(member) => (
              <MemberRow
                member={member()}
                isMe={member().id === props.myId}
                onSetPassword={members.setPassword}
                onRemove={members.remove}
              />
            )}
          </For>
        </ul>
      </Loading>
      <AddMemberForm onAdd={members.add} />
    </section>
  );
}

function MemberRow(props: {
  member: Member;
  isMe: boolean;
  onSetPassword: (id: string, password: string) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
}) {
  const [editing, setEditing] = createSignal(false);
  const [changed, setChanged] = createSignal(false);
  const submit = createFormSubmit(async (data) => {
    await props.onSetPassword(props.member.id, text(data, "password"));
    setEditing(false);
    setChanged(true);
  });

  async function remove() {
    try {
      await props.onRemove(props.member.id);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }

  return (
    <li class={styles.member}>
      <div class={styles.memberLine}>
        <div class={styles.who}>
          <span class={styles.name}>
            {props.member.name}
            <Show when={props.member.role === "admin"}>
              <span class={styles.badge}>Admin</span>
            </Show>
          </span>
          <span class={styles.muted}>{props.member.email}</span>
        </div>
        <div class={styles.actions}>
          <Button
            aria-label={`Set a new password for ${props.member.name}`}
            onClick={() => {
              setChanged(false);
              setEditing((open) => !open);
            }}
          >
            Set password
          </Button>
          <Show when={props.member.role !== "admin"}>
            <ConfirmButton
              aria-label={`Remove ${props.member.name}`}
              title={`Remove ${props.member.name}?`}
              description="They are signed out everywhere and can no longer sign in. Their documents stay in the vault."
              confirmLabel="Remove"
              pendingLabel="Removing"
              onConfirm={remove}
            >
              Remove
            </ConfirmButton>
          </Show>
        </div>
      </div>
      <Show when={editing()}>
        <form class={styles.passwordForm} onSubmit={submit.onSubmit}>
          <TextField
            label={`New password for ${props.member.name}`}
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
          <Show when={submit.error()}>{(message) => <Alert>{message()}</Alert>}</Show>
          <div class={styles.actions}>
            <Button type="submit" variant="primary" pending={submit.pending()} pendingLabel="Saving">
              Save password
            </Button>
            <Button onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      </Show>
      <Show when={changed()}>
        <Alert tone="success">Password changed for {props.member.name}.</Alert>
      </Show>
    </li>
  );
}

function AddMemberForm(props: { onAdd: (account: NewAccount) => Promise<unknown> }) {
  const [emailTaken, setEmailTaken] = createSignal<string>();
  const [added, setAdded] = createSignal<string>();
  const submit = createFormSubmit(async (data, form) => {
    setAdded(undefined);
    const account = {
      name: text(data, "name").trim(),
      email: text(data, "email"),
      password: text(data, "password"),
    };
    try {
      await props.onAdd(account);
    } catch (error) {
      if (error instanceof ORPCError && error.code === "CONFLICT") {
        setEmailTaken(error.message);
        return;
      }
      throw error;
    }
    form.reset();
    setAdded(`${account.name} can now sign in.`);
  });

  return (
    <form class={styles.addForm} onSubmit={submit.onSubmit} aria-labelledby="add-member-title">
      <h3 id="add-member-title" class={styles.formTitle}>
        Add a member
      </h3>
      <TextField label="Name" name="name" autocomplete="off" required maxLength={100} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autocomplete="off"
        required
        maxLength={254}
        error={emailTaken()}
        onInput={() => setEmailTaken(undefined)}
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
      <Show when={submit.error()}>{(message) => <Alert>{message()}</Alert>}</Show>
      <Show when={added()}>{(message) => <Alert tone="success">{message()}</Alert>}</Show>
      <div class={styles.actions}>
        <Button type="submit" variant="primary" pending={submit.pending()} pendingLabel="Adding">
          Add member
        </Button>
      </div>
    </form>
  );
}
