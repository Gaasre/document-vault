import {
  type DocType,
  MAX_PASSWORD_LENGTH,
  type Member,
  MIN_PASSWORD_LENGTH,
  type PersonDetails,
  type SignInDetails,
  STATS_PATH,
} from "@document-vault/contract";
import {
  ConfirmDialog,
  Dialog,
  FieldGroup,
  Menu,
  MenuItem,
  MenuSeparator,
  MoreIcon,
  NameDialog,
  PlusIcon,
  RetryIcon,
  Screen,
  SecretField,
  SegmentedControl,
  SmallPlusIcon,
  SwitchField,
  showToast,
  TextField,
} from "@document-vault/ui";
import { ORPCError } from "@orpc/client";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Match, Show, Switch, useContext } from "solid-js";
import { auth } from "../../lib/api";
import { copyToClipboard } from "../../lib/clipboard";
import { errorMessage } from "../../lib/errors";
import { useLibrarySearch } from "../../lib/library-search";
import { loadPage } from "../../lib/page";
import { SessionContext, signedInMember } from "../../lib/session";
import { applyTheme, savedTheme, type Theme } from "../../lib/theme";
import {
  changeOwnPassword,
  createApiKey,
  createPeople,
  createSystemInfo,
  createTypes,
  type PeopleActions,
} from "./settings.data";
import styles from "./settings-page.module.css";

/**
 * Settings, over the library: the People list for the admin, or a member's own
 * account, then the types, how the app looks and, for the admin, the API key.
 */
export function SettingsPage() {
  const library = useLibrarySearch();
  const { session } = useContext(SessionContext);
  const me = createMemo(() => signedInMember(session()));
  const info = createSystemInfo();

  return (
    <Screen backHref={library.href()} label="Settings" width="narrow">
      <h1 class={styles.title}>Settings</h1>
      <Switch>
        <Match when={me()?.role === "admin"}>
          <Row title="People">
            <People myId={me()?.id ?? ""} />
          </Row>
        </Match>
        <Match when={me()}>
          {(member) => (
            <Row title="Account">
              <Account member={member()} />
            </Row>
          )}
        </Match>
      </Switch>
      <Row title="Types">
        <Types />
      </Row>
      <Row title="Appearance">
        <Appearance />
      </Row>
      <Show when={me()?.role === "admin"}>
        <Row title="API key">
          <ApiKey />
        </Row>
      </Show>
      <p class={styles.footer}>
        {info().name} {info().version}
      </p>
    </Screen>
  );
}

function Row(props: { title: string; children: JSX.Element }) {
  return (
    <section class={styles.row} aria-label={props.title}>
      <h2 class={styles.rowTitle}>{props.title}</h2>
      <div class={styles.rowContent}>{props.children}</div>
    </section>
  );
}

/** A member's own line: changing their password and signing out. Renaming is the admin's. */
function Account(props: { member: Member }) {
  const [changing, setChanging] = createSignal(false);

  return (
    <>
      <div class={styles.person}>
        <span class={styles.who}>
          <b dir="auto">{props.member.name}</b>
          <small>{props.member.email}</small>
        </span>
        <Menu look="icon" label={`Options for ${props.member.name}`} trigger={<MoreIcon />}>
          <MenuItem onSelect={() => setChanging(true)}>Change password</MenuItem>
          <MenuItem onSelect={signOut}>Sign out</MenuItem>
        </Menu>
      </div>
      <Show when={changing()}>
        <ChangePasswordDialog onClose={() => setChanging(false)} />
      </Show>
    </>
  );
}

/** Which dialog is open, and for whom. */
type PersonDialog = "rename" | "password" | "own-password" | "sign-in" | "stop" | "remove";
type Open = { kind: "add" } | { kind: PersonDialog; person: PersonDetails } | undefined;

function People(props: { myId: string }) {
  const { reload } = useContext(SessionContext);
  const { people, ...changes } = createPeople();
  const [open, setOpen] = createSignal<Open>();
  const actions: PeopleActions = {
    ...changes,
    // The account menu shows the admin's own name, so renaming themselves reloads it.
    rename: async (id, name) => {
      await changes.rename(id, name);
      if (id === props.myId) await reload();
    },
  };
  const close = () => setOpen(undefined);
  const person = () => {
    const now = open();
    return now && now.kind !== "add" ? now.person : undefined;
  };

  return (
    <>
      <ul class={styles.people} aria-label="People">
        <For each={people()} keyed={(each) => each.id}>
          {(each) => <PersonRow person={each()} isMe={each().id === props.myId} onOpen={setOpen} />}
        </For>
      </ul>
      <button type="button" class={styles.quiet} onClick={() => setOpen({ kind: "add" })}>
        <PlusIcon />
        Add person
      </button>

      <AddPersonDialog open={open()?.kind === "add"} onClose={close} onAdd={actions.add} />
      <Show when={person()} keyed>
        {(who) => (
          <Switch>
            <Match when={open()?.kind === "rename"}>
              <RenameDialog person={who} onClose={close} onRename={(name) => actions.rename(who.id, name)} />
            </Match>
            <Match when={open()?.kind === "password"}>
              <PasswordDialog
                person={who}
                onClose={close}
                onSave={(password) => actions.setPassword(who.id, password)}
              />
            </Match>
            <Match when={open()?.kind === "own-password"}>
              <ChangePasswordDialog onClose={close} />
            </Match>
            <Match when={open()?.kind === "sign-in"}>
              <SignInDialog
                person={who}
                onClose={close}
                onAllow={(signIn) => actions.allowSignIn(who.id, signIn)}
              />
            </Match>
            <Match when={open()?.kind === "stop"}>
              <ConfirmDialog
                open
                onOpenChange={(next) => !next && close()}
                title={`Stop ${who.name} signing in?`}
                description={`${who.name} stays in the vault, with every document.`}
                cancelLabel="Keep"
                confirmLabel="Stop sign-in"
                pendingLabel="Stopping"
                onConfirm={() =>
                  confirmed(() => actions.stopSignIn(who.id), `${who.name} can no longer sign in`)
                }
              />
            </Match>
            <Match when={open()?.kind === "remove"}>
              <ConfirmDialog
                open
                onOpenChange={(next) => !next && close()}
                title={`Remove ${who.name}?`}
                description={
                  who.signIn
                    ? `${who.name} can no longer sign in. Only someone without documents can be removed.`
                    : "Only someone without documents can be removed."
                }
                cancelLabel="Keep"
                confirmLabel="Remove"
                pendingLabel="Removing"
                onConfirm={() => confirmed(() => actions.remove(who.id), `${who.name} was removed`)}
              />
            </Match>
          </Switch>
        )}
      </Show>
    </>
  );
}

/** Runs a change asked for in a question; its message shows there if it fails. */
async function confirmed(change: () => Promise<unknown>, done: string) {
  try {
    await change();
  } catch (error) {
    throw new Error(errorMessage(error));
  }
  showToast(done);
}

async function signOut() {
  try {
    await auth.signOut();
  } catch {
    showToast("Could not sign out. Try again.");
    return;
  }
  loadPage("/sign-in");
}

function PersonRow(props: { person: PersonDetails; isMe: boolean; onOpen: (open: Open) => void }) {
  const open = (kind: PersonDialog) => props.onOpen({ kind, person: props.person });
  const isAdmin = () => props.person.signIn?.role === "admin";

  return (
    <li class={styles.person}>
      <span class={styles.who}>
        <b dir="auto">{props.person.name}</b>
        <Show when={props.person.signIn}>{(signIn) => <small>{signIn().email}</small>}</Show>
      </span>
      <Show when={isAdmin()}>
        <span class={styles.role}>Admin</span>
      </Show>
      <Menu look="icon" label={`Options for ${props.person.name}`} trigger={<MoreIcon />}>
        <MenuItem onSelect={() => open("rename")}>Rename</MenuItem>
        <Switch>
          <Match when={props.isMe}>
            <MenuItem onSelect={() => open("own-password")}>Change password</MenuItem>
            <MenuItem onSelect={signOut}>Sign out</MenuItem>
          </Match>
          <Match when={props.person.signIn}>
            <MenuItem onSelect={() => open("password")}>Set a new password</MenuItem>
            <Show when={!isAdmin()}>
              <MenuSeparator />
              <MenuItem destructive onSelect={() => open("stop")}>
                Stop sign-in…
              </MenuItem>
              <MenuItem destructive onSelect={() => open("remove")}>
                Remove…
              </MenuItem>
            </Show>
          </Match>
          <Match when={!props.person.signIn}>
            <MenuItem onSelect={() => open("sign-in")}>Let them sign in…</MenuItem>
            <MenuSeparator />
            <MenuItem destructive onSelect={() => open("remove")}>
              Remove…
            </MenuItem>
          </Match>
        </Switch>
      </Menu>
    </li>
  );
}

/**
 * The state of a dialog's fields: what is wrong and with which field, how
 * many tries failed (each shakes the group), and whether it is saving.
 */
function createDialogForm() {
  const [problem, setProblem] = createSignal<{ field: string; message: string }>();
  const [attempt, setAttempt] = createSignal(0);
  const [pending, setPending] = createSignal(false);

  function fail(field: string, message: string) {
    setProblem({ field, message });
    setAttempt((count) => count + 1);
  }

  /** Runs a save, turning the server's known answers into a line under the right field. */
  async function run(save: () => Promise<unknown>, fields: Record<string, string>): Promise<boolean> {
    setPending(true);
    try {
      await save();
      setProblem(undefined);
      return true;
    } catch (error) {
      const code = error instanceof ORPCError ? error.code : "";
      fail(fields[code] ?? "", errorMessage(error));
      return false;
    } finally {
      setPending(false);
    }
  }

  return {
    problem,
    attempt,
    pending,
    fail,
    run,
    invalid: (field: string) => problem()?.field === field,
    clear: () => setProblem(undefined),
  };
}

const EMAIL = /^\S+@\S+\.\S+$/;

/** Checks sign-in details as the form is submitted, and says what is wrong with the first bad one. */
function checkSignIn(data: FormData, form: ReturnType<typeof createDialogForm>): SignInDetails | undefined {
  const email = String(data.get("email") ?? "").trim();
  const password = String(data.get("password") ?? "");
  if (!email) form.fail("email", "Enter an email.");
  else if (!EMAIL.test(email)) form.fail("email", "That does not look like an email address.");
  else if (password.length < MIN_PASSWORD_LENGTH)
    form.fail("password", `Use ${MIN_PASSWORD_LENGTH} characters or more.`);
  else return { email, password };
  return undefined;
}

function AddPersonDialog(props: {
  open: boolean;
  onClose: () => void;
  onAdd: (input: { name: string; signIn?: SignInDetails }) => Promise<unknown>;
}) {
  const form = createDialogForm();
  const [canSignIn, setCanSignIn] = createSignal(false);

  async function submit(element: HTMLFormElement) {
    const data = new FormData(element);
    const name = String(data.get("name") ?? "").trim();
    if (!name) return form.fail("name", "Enter a name.");
    const signIn = canSignIn() ? checkSignIn(data, form) : undefined;
    if (canSignIn() && !signIn) return;
    const done = await form.run(() => props.onAdd(signIn ? { name, signIn } : { name }), {
      CONFLICT: "name",
      EMAIL_TAKEN: "email",
    });
    if (!done) return;
    showToast(signIn ? `${name} can now sign in` : `${name} was added`);
    setCanSignIn(false);
    props.onClose();
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (open) return;
        form.clear();
        setCanSignIn(false);
        props.onClose();
      }}
      title="Add a person"
      description="Documents belong to the people here: someone in the household, the car, the flat."
      submitLabel="Add"
      pending={form.pending()}
      onSubmit={submit}
    >
      <FieldGroup
        surface="dialog"
        error={form.problem()?.field === "name" ? form.problem()?.message : undefined}
        attempt={form.attempt()}
      >
        <TextField
          label="Name"
          name="name"
          maxLength={60}
          invalid={form.invalid("name")}
          onInput={form.clear}
        />
      </FieldGroup>
      <SwitchField label="Can sign in" checked={canSignIn()} onChange={setCanSignIn} />
      <Show when={canSignIn()}>
        <div class={styles.reveal}>
          <SignInFields form={form} />
        </div>
      </Show>
      <Show when={form.problem() && form.problem()?.field === ""}>
        <p class={styles.problem} role="alert">
          {form.problem()?.message}
        </p>
      </Show>
    </Dialog>
  );
}

function SignInFields(props: { form: ReturnType<typeof createDialogForm> }) {
  const message = () => {
    const problem = props.form.problem();
    return problem && (problem.field === "email" || problem.field === "password")
      ? problem.message
      : undefined;
  };
  return (
    <FieldGroup surface="dialog" error={message()} attempt={props.form.attempt()}>
      <TextField
        label="Email"
        name="email"
        type="email"
        autocomplete="off"
        maxLength={254}
        invalid={props.form.invalid("email")}
        onInput={props.form.clear}
      />
      <TextField
        label={`Password, ${MIN_PASSWORD_LENGTH} characters or more`}
        name="password"
        type="password"
        autocomplete="new-password"
        maxLength={128}
        invalid={props.form.invalid("password")}
        onInput={props.form.clear}
      />
    </FieldGroup>
  );
}

function RenameDialog(props: {
  person: PersonDetails;
  onClose: () => void;
  onRename: (name: string) => Promise<unknown>;
}) {
  const form = createDialogForm();

  async function submit(element: HTMLFormElement) {
    const name = String(new FormData(element).get("name") ?? "").trim();
    if (!name) return form.fail("name", "Enter a name.");
    if (name === props.person.name) return props.onClose();
    if (await form.run(() => props.onRename(name), { CONFLICT: "name" })) {
      showToast("Saved");
      props.onClose();
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title={`Rename ${props.person.name}`}
      submitLabel="Save"
      pending={form.pending()}
      onSubmit={submit}
    >
      <FieldGroup surface="dialog" error={form.problem()?.message} attempt={form.attempt()}>
        <TextField
          label="Name"
          name="name"
          maxLength={60}
          value={props.person.name}
          invalid={form.invalid("name")}
          onInput={form.clear}
        />
      </FieldGroup>
    </Dialog>
  );
}

/** The admin sets a new password for someone who forgot theirs. */
function PasswordDialog(props: {
  person: PersonDetails;
  onClose: () => void;
  onSave: (password: string) => Promise<unknown>;
}) {
  const form = createDialogForm();

  async function submit(element: HTMLFormElement) {
    const password = String(new FormData(element).get("password") ?? "");
    if (password.length < MIN_PASSWORD_LENGTH) {
      return form.fail("password", `Use ${MIN_PASSWORD_LENGTH} characters or more.`);
    }
    if (await form.run(() => props.onSave(password), {})) {
      showToast("Password changed");
      props.onClose();
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title={`New password for ${props.person.name}`}
      description={`${props.person.name} is signed out everywhere and signs in again with it. The vault sends no email, so pass it on yourself.`}
      submitLabel="Set password"
      pending={form.pending()}
      onSubmit={submit}
    >
      <FieldGroup surface="dialog" error={form.problem()?.message} attempt={form.attempt()}>
        <NewPasswordField form={form} />
      </FieldGroup>
    </Dialog>
  );
}

/** Anyone changes their own password, the admin included, once they give their current one. */
function ChangePasswordDialog(props: { onClose: () => void }) {
  const form = createDialogForm();

  async function submit(element: HTMLFormElement) {
    const data = new FormData(element);
    const currentPassword = String(data.get("current-password") ?? "");
    const newPassword = String(data.get("password") ?? "");
    if (!currentPassword) return form.fail("current-password", "Enter your current password.");
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return form.fail("password", `Use ${MIN_PASSWORD_LENGTH} characters or more.`);
    }
    const done = await form.run(() => changeOwnPassword({ currentPassword, newPassword }), {
      WRONG_PASSWORD: "current-password",
    });
    if (done) {
      showToast("Password changed");
      props.onClose();
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title="Change your password"
      description="Your other devices are signed out."
      submitLabel="Change password"
      pending={form.pending()}
      onSubmit={submit}
    >
      <FieldGroup surface="dialog" error={form.problem()?.message} attempt={form.attempt()}>
        <TextField
          label="Current password"
          name="current-password"
          type="password"
          autocomplete="current-password"
          maxLength={MAX_PASSWORD_LENGTH}
          invalid={form.invalid("current-password")}
          onInput={form.clear}
        />
        <NewPasswordField form={form} />
      </FieldGroup>
    </Dialog>
  );
}

function NewPasswordField(props: { form: ReturnType<typeof createDialogForm> }) {
  return (
    <TextField
      label={`New password, ${MIN_PASSWORD_LENGTH} characters or more`}
      name="password"
      type="password"
      autocomplete="new-password"
      maxLength={MAX_PASSWORD_LENGTH}
      invalid={props.form.invalid("password")}
      onInput={props.form.clear}
    />
  );
}

function SignInDialog(props: {
  person: PersonDetails;
  onClose: () => void;
  onAllow: (signIn: SignInDetails) => Promise<unknown>;
}) {
  const form = createDialogForm();

  async function submit(element: HTMLFormElement) {
    const signIn = checkSignIn(new FormData(element), form);
    if (!signIn) return;
    if (await form.run(() => props.onAllow(signIn), { EMAIL_TAKEN: "email" })) {
      showToast(`${props.person.name} can now sign in`);
      props.onClose();
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title={`Let ${props.person.name} sign in?`}
      description={`${props.person.name} will see every document. The vault sends no email, so pass the password on yourself.`}
      submitLabel="Allow"
      pending={form.pending()}
      onSubmit={submit}
    >
      <SignInFields form={form} />
    </Dialog>
  );
}

/** Which type dialog is open, and for which type. */
type TypeDialog = { kind: "new" } | { kind: "rename" | "remove"; type: DocType } | undefined;

function Types() {
  const types = createTypes();
  const [open, setOpen] = createSignal<TypeDialog>();
  const close = () => setOpen(undefined);
  const chosen = () => {
    const now = open();
    return now && now.kind !== "new" ? now.type : undefined;
  };

  return (
    <>
      <ul class={styles.chips} aria-label="Types">
        <For each={types.types()} keyed={(type) => type.id}>
          {(type) => (
            <li>
              <Menu
                look="chip"
                align="start"
                label={`${type().name}, ${plural(types.count(type().id), "document")}`}
                trigger={
                  <>
                    <span dir="auto">{type().name}</span>
                    <small>{types.count(type().id)}</small>
                  </>
                }
              >
                <MenuItem onSelect={() => setOpen({ kind: "rename", type: type() })}>Rename</MenuItem>
                <MenuSeparator />
                <MenuItem destructive onSelect={() => setOpen({ kind: "remove", type: type() })}>
                  Remove…
                </MenuItem>
              </Menu>
            </li>
          )}
        </For>
        <li>
          <button
            type="button"
            class={styles.newChip}
            aria-label="New type"
            onClick={() => setOpen({ kind: "new" })}
          >
            <SmallPlusIcon />
          </button>
        </li>
      </ul>
      <NameDialog
        open={open()?.kind === "new"}
        onOpenChange={(next) => !next && close()}
        title="New type"
        label="Type"
        submitLabel="Add type"
        onSubmit={async (name) => {
          await refused(types.add(name));
          showToast(`${name} was added`);
        }}
      />
      <Show when={chosen()} keyed>
        {(type) => (
          <Switch>
            <Match when={open()?.kind === "rename"}>
              <NameDialog
                open
                onOpenChange={(next) => !next && close()}
                title={`Rename ${type.name}`}
                label="Type"
                submitLabel="Rename"
                value={type.name}
                onSubmit={async (name) => {
                  if (name === type.name) return;
                  await refused(types.rename(type.id, name));
                  showToast("Saved");
                }}
              />
            </Match>
            {/* A type documents still have stays; the question says so instead of offering to remove it. */}
            <Match when={open()?.kind === "remove" && types.count(type.id) > 0}>
              <Dialog
                open
                notice
                onOpenChange={(next) => !next && close()}
                title={`${type.name} is still in use`}
                description={`${plural(types.count(type.id), "document")} ${types.count(type.id) === 1 ? "has" : "have"} this type. Give ${types.count(type.id) === 1 ? "it" : "them"} another type first.`}
                submitLabel="OK"
                onSubmit={close}
              />
            </Match>
            <Match when={open()?.kind === "remove"}>
              <ConfirmDialog
                open
                onOpenChange={(next) => !next && close()}
                title={`Remove ${type.name}?`}
                description="No document has this type, so nothing else changes."
                cancelLabel="Keep"
                confirmLabel="Remove"
                pendingLabel="Removing"
                onConfirm={() => confirmed(() => types.remove(type.id), `${type.name} was removed`)}
              />
            </Match>
          </Switch>
        )}
      </Show>
    </>
  );
}

/** Lets a change's refusal show in a dialog, in the words people read elsewhere. */
async function refused(change: Promise<unknown>): Promise<void> {
  try {
    await change;
  } catch (error) {
    throw new Error(errorMessage(error));
  }
}

/** "1 document", "3 documents". */
function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** The key a home dashboard reads the vault's numbers with. Only the admin sees it. */
function ApiKey() {
  const apiKey = createApiKey();
  const [regenerating, setRegenerating] = createSignal(false);

  async function create() {
    try {
      await apiKey.generate();
      showToast("Key created");
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  // Over plain HTTP the copy must happen while the press is handled, so the key is already here.
  async function copy(key: string) {
    try {
      await copyToClipboard(key);
      showToast("Key copied");
    } catch {
      showToast("Could not copy the key");
    }
  }

  return (
    <>
      <p class={styles.note}>
        A dashboard reads the vault's numbers at{" "}
        <span class={styles.address}>{location.origin + STATS_PATH}</span>, sending this key as a Bearer
        token. The key opens nothing else.
      </p>
      <Show
        when={apiKey.key()}
        fallback={
          <button type="button" class={styles.quiet} onClick={create}>
            <PlusIcon />
            Create key
          </button>
        }
      >
        {(key) => (
          <>
            <SecretField label="API key" value={key()} onCopy={() => copy(key())} />
            <button type="button" class={styles.quiet} onClick={() => setRegenerating(true)}>
              <RetryIcon />
              Regenerate key
            </button>
          </>
        )}
      </Show>
      <ConfirmDialog
        open={regenerating()}
        onOpenChange={setRegenerating}
        title="Regenerate the API key?"
        description="The current key stops working at once. Dashboards that use it need the new one."
        cancelLabel="Keep"
        confirmLabel="Regenerate"
        pendingLabel="Regenerating"
        onConfirm={() => confirmed(apiKey.generate, "New key created")}
      />
    </>
  );
}

function Appearance() {
  const [theme, setTheme] = createSignal<Theme>(savedTheme());
  return (
    <SegmentedControl
      label="Appearance"
      options={[
        { value: "system", label: "System" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
      ]}
      value={theme()}
      onChange={(next) => {
        setTheme(next);
        applyTheme(next);
      }}
    />
  );
}
