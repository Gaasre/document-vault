import {
  AddIcon,
  Alert,
  Button,
  ConfirmDialog,
  DateValue,
  DetailList,
  DetailRow,
  Dialog,
  DownloadIcon,
  FieldGroup,
  FileList,
  type FilterKind,
  IconButton,
  Menu,
  MenuChoices,
  MenuHeading,
  MenuItem,
  MenuNote,
  MenuSeparator,
  MoreIcon,
  OptionRow,
  PeopleHeading,
  SearchField,
  SecretField,
  SegmentedControl,
  SwitchField,
  showToast,
  TagsInput,
  TextField,
  TitleField,
  VaultMark,
} from "@document-vault/ui";
import { createMemo, createSignal } from "solid-js";
import styles from "./dev-ui-page.module.css";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const PEOPLE = [
  { value: "max", label: "Max" },
  { value: "erika", label: "Erika" },
  { value: "leo", label: "Leo" },
  { value: "car", label: "Car" },
];

const TYPES = [
  "Invoice",
  "Contract",
  "ID",
  "Payslip",
  "Tax",
  "Medical",
  "Insurance",
  "Receipt",
  "School",
  "Other",
];
const TAGS = [
  "doctor",
  "tax 2025",
  "warranty until 2031",
  "landlord",
  "Kfz",
  "salary",
  "utilities",
  "lab",
  "Musterbank",
];
const YEARS = ["2026", "2025", "2023", "2021"];

/** Development-only catalog of the ui components in their states. Not part of production builds. */
export function DevUiPage() {
  const [title, setTitle] = createSignal("Rental contract");
  const [persons, setPersons] = createSignal<string[]>(["erika"]);
  const [type, setType] = createSignal<string | null>(null);
  const [date, setDate] = createSignal<string | null>("2025-03-14");
  const [tags, setTags] = createSignal(["tax 2025", "landlord"]);
  const [dialog, setDialog] = createSignal(false);
  const [confirm, setConfirm] = createSignal(false);
  const [canSignIn, setCanSignIn] = createSignal(false);
  const [theme, setTheme] = createSignal("system");
  const [attempt, setAttempt] = createSignal(0);
  const [query, setQuery] = createSignal("");
  const [filters, setFilters] = createSignal<Record<string, string | null>>({ type: "Invoice" });
  const [chosenPerson, setChosenPerson] = createSignal<string | null>(null);

  const counted = (values: string[]) =>
    values.map((value, index) => ({ value, label: value, count: Math.max(1, 9 - index) }));
  const kinds = createMemo<FilterKind[]>(() => [
    { key: "type", label: "Type", values: counted(TYPES), chosen: filters().type ?? null },
    { key: "tag", label: "Tag", values: counted(TAGS), chosen: filters().tag ?? null },
    {
      key: "year",
      label: "Year",
      values: counted(YEARS),
      chosen: filters().year ?? null,
      offers: (typed) => /^\d{2,4}$/.test(typed),
    },
  ]);

  return (
    <main class={styles.page}>
      <h1 class={styles.title}>Components</h1>

      <section class={styles.section} aria-label="Search">
        <h2 class={styles.heading}>Search field with the two-step filter list</h2>
        <div class={styles.island} data-search-island="">
          <SearchField
            query={query()}
            onQuery={setQuery}
            kinds={kinds()}
            onFilter={(kind, value) => setFilters((now) => ({ ...now, [kind]: value }))}
            status={`Searching for “${query()}”`}
          />
        </div>
        <PeopleHeading
          people={[
            { id: null, name: "Everyone", count: 14 },
            { id: "max", name: "Max", count: 5 },
            { id: "erika", name: "Erika", count: 4 },
            { id: "leo", name: "Leo", count: 3 },
            { id: "car", name: "Car", count: 0 },
          ]}
          chosen={chosenPerson()}
          onChoose={setChosenPerson}
        />
      </section>

      <section class={styles.section} aria-label="Buttons">
        <h2 class={styles.heading}>Buttons</h2>
        <div class={styles.row}>
          <Button variant="primary" icon={<DownloadIcon />}>
            Download
          </Button>
          <Button variant="primary" size="capsule">
            Choose files
          </Button>
          <Button>Cancel</Button>
          <Button variant="danger">Delete</Button>
          <Button variant="quiet" icon={<AddIcon />}>
            Add person
          </Button>
          <Button variant="primary" onClick={() => wait(1500)} pendingLabel="Saving">
            Slow action
          </Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
          <IconButton label="More">
            <MoreIcon />
          </IconButton>
          <VaultMark />
        </div>
      </section>

      <section class={styles.section} aria-label="Fields">
        <h2 class={styles.heading}>Field group, secret, switch and segmented control</h2>
        <div class={styles.form}>
          <FieldGroup error={attempt() > 0 ? "Use 12 characters or more." : undefined} attempt={attempt()}>
            <TextField label="Email" name="email" type="email" />
            <TextField label="Password" name="password" type="password" invalid={attempt() > 0} />
          </FieldGroup>
          <Button variant="primary" size="lg" onClick={() => setAttempt((count) => count + 1)}>
            Shake it
          </Button>
          <SecretField
            label="API key"
            value="dv_example-key-for-the-catalog"
            onCopy={() => showToast("Copied")}
          />
          <SwitchField label="Can sign in" checked={canSignIn()} onChange={setCanSignIn} />
          <SegmentedControl
            label="Appearance"
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            value={theme()}
            onChange={setTheme}
          />
          <Alert>Could not sign out. Check your connection and try again.</Alert>
        </div>
      </section>

      <section class={styles.section} aria-label="Menus and dialogs">
        <h2 class={styles.heading}>Menus, dialogs and toasts</h2>
        <div class={styles.row}>
          <Menu look="icon" label="More" trigger={<MoreIcon />}>
            <MenuNote>Added 12 Nov 2026 by Max</MenuNote>
            <MenuItem onSelect={() => showToast("Link copied")}>Copy link</MenuItem>
            <MenuSeparator />
            <MenuItem destructive onSelect={() => setConfirm(true)}>
              Delete document…
            </MenuItem>
          </Menu>
          <Menu look="avatar" label="Account" trigger="M">
            <MenuHeading title="Max Mustermann" detail="max@example.com" />
            <MenuItem onSelect={() => {}}>Settings</MenuItem>
            <MenuItem onSelect={() => {}}>Sign out</MenuItem>
          </Menu>
          <Button onClick={() => setDialog(true)}>Open a dialog</Button>
          <Button onClick={() => showToast("Saved")}>Show a toast</Button>
        </div>
        <Dialog
          open={dialog()}
          onOpenChange={setDialog}
          title="Add a person"
          submitLabel="Add"
          onSubmit={() => setDialog(false)}
        >
          <FieldGroup surface="dialog">
            <TextField label="Name" name="name" />
          </FieldGroup>
        </Dialog>
        <ConfirmDialog
          open={confirm()}
          onOpenChange={setConfirm}
          title="Delete “Passport”?"
          description="It is removed for everyone, and there is no bin to bring it back from."
          cancelLabel="Keep it"
          confirmLabel="Delete"
          onConfirm={() => wait(800)}
        />
      </section>

      <section class={styles.section} aria-label="Details">
        <h2 class={styles.heading}>Details</h2>
        <div class={styles.panel}>
          <TitleField label="Title" placeholder="Name this document" value={title()} onInput={setTitle} />
          <DetailList>
            <DetailRow label={persons().length > 1 ? "People" : "Person"}>
              <OptionRow
                label="Person"
                options={PEOPLE}
                value={persons()}
                onChange={setPersons}
                onAdd={async (name) => name}
                addLabel="New person"
              />
            </DetailRow>
            <DetailRow label="Type" invalid={!type()}>
              <Menu look="value" align="start" label="Type" trigger={type() ?? "Choose"}>
                <MenuChoices
                  options={TYPES.map((name) => ({ value: name, label: name }))}
                  value={type()}
                  onChange={setType}
                />
              </Menu>
            </DetailRow>
            <DetailRow label="Date">
              <DateValue
                label="Date on the document"
                value={date()}
                onChange={setDate}
                format={(day) => day}
              />
            </DetailRow>
            <DetailRow label="Tags" wrap>
              <TagsInput label="Add a tag" value={tags()} onChange={setTags} />
            </DetailRow>
          </DetailList>
          <FileList
            label="Files"
            files={[
              { key: "a", name: "mietvertrag-seite-1.pdf", meta: "PDF, 1.2 MB" },
              { key: "b", name: "mietvertrag-seite-2.pdf", progress: 0.4 },
              { key: "c", name: "scan.heic", problem: "Upload failed" },
            ]}
            actions={(file) => (
              <IconButton size="sm" label={`Download ${file.name}`}>
                <DownloadIcon />
              </IconButton>
            )}
          />
        </div>
      </section>
    </main>
  );
}
