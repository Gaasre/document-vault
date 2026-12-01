import {
  Alert,
  Button,
  ButtonLink,
  ChoiceField,
  ConfirmButton,
  FileDrop,
  ProgressBar,
  TagsField,
  TextField,
} from "@document-vault/ui";
import { createSignal, For } from "solid-js";
import styles from "./dev-ui-page.module.css";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const people = [
  { value: "max", label: "Max Mustermann" },
  { value: "erika", label: "Erika Mustermann" },
  { value: "car", label: "Car" },
];

/** Development-only catalog of every ui component in every state. Not part of production builds. */
export function DevUiPage() {
  const [options, setOptions] = createSignal(people);
  const [person, setPerson] = createSignal<string | null>("erika");
  const [tags, setTags] = createSignal(["tax 2025"]);
  const [dropped, setDropped] = createSignal<string[]>([]);

  return (
    <main class={styles.page}>
      <h1>Components</h1>

      <section class={styles.section}>
        <h2>Button</h2>
        <div class={styles.row}>
          <Button variant="primary">Primary</Button>
          <Button>Secondary</Button>
          <Button variant="danger">Danger</Button>
          <Button disabled>Disabled</Button>
          <Button pending>Pending</Button>
          <Button variant="primary" onClick={() => wait(1500)}>
            Pending for 1.5 s
          </Button>
          <ButtonLink href="/_ui">ButtonLink</ButtonLink>
        </div>
      </section>

      <section class={styles.section}>
        <h2>ChoiceField and TagsField</h2>
        <div class={styles.form}>
          <ChoiceField
            label="Person"
            options={options()}
            value={person()}
            onChange={setPerson}
            onCreate={async (name) => {
              await wait(600);
              if (name.length > 20) throw new Error("Names are 20 characters at most here.");
              const value = name.toLowerCase();
              setOptions((list) => [...list, { value, label: name }]);
              return value;
            }}
            description="Type a new name to add it; over 20 characters fails."
          />
          <ChoiceField label="Without adding" options={people} value={null} onChange={() => {}} />
          <ChoiceField
            label="With an error"
            options={people}
            value={null}
            onChange={() => {}}
            error="Choose one."
          />
          <TagsField
            label="Tags"
            value={tags()}
            onChange={setTags}
            suggestions={["car purchase", "tax 2025"]}
          />
        </div>
      </section>

      <section class={styles.section}>
        <h2>FileDrop and ProgressBar</h2>
        <FileDrop
          title="Drop files here"
          hint="Over 1 MB is refused here."
          buttonLabel="Choose files"
          maxSize={1024 * 1024}
          onFiles={(files) => setDropped((names) => [...names, ...files.map((file) => file.name)])}
          onRefuse={(refused) =>
            setDropped((names) => [...names, ...refused.map(({ file }) => `refused: ${file.name}`)])
          }
        />
        <ul>
          <For each={dropped()}>{(name) => <li>{name}</li>}</For>
        </ul>
        <div class={styles.form}>
          <ProgressBar label="At 40 %" value={40} />
          <ProgressBar label="Done" value={100} />
          <ProgressBar label="Unknown" value={null} />
        </div>
      </section>

      <section class={styles.section}>
        <h2>TextField</h2>
        <form class={styles.form} onSubmit={(event) => event.preventDefault()}>
          <TextField label="Name" name="name" required />
          <TextField
            label="Email"
            name="email"
            type="email"
            required
            description="Submit empty to see the check."
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autocomplete="new-password"
            minLength={12}
            description="At least 12 characters."
          />
          <TextField label="With an error" name="taken" error="An account with this email already exists." />
          <TextField label="Date" name="date" type="date" />
          <div>
            <Button type="submit" variant="primary">
              Submit
            </Button>
          </div>
        </form>
      </section>

      <section class={styles.section}>
        <h2>Alert</h2>
        <Alert>Could not reach the vault. Check your connection and try again.</Alert>
        <Alert tone="success">Password changed.</Alert>
      </section>

      <section class={styles.section}>
        <h2>ConfirmButton</h2>
        <div class={styles.row}>
          <ConfirmButton
            title="Remove Erika Mustermann?"
            description="She is signed out everywhere and can no longer sign in."
            confirmLabel="Remove"
            onConfirm={() => wait(1000)}
          >
            Remove after 1 s
          </ConfirmButton>
          <ConfirmButton
            title="Remove Erika Mustermann?"
            description="This one fails, to show the error."
            confirmLabel="Remove"
            onConfirm={() =>
              wait(800).then(() => Promise.reject(new Error("This account no longer exists.")))
            }
          >
            Remove and fail
          </ConfirmButton>
        </div>
      </section>
    </main>
  );
}
