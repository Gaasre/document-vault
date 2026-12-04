import { type Document, type DocumentFile, fileUrls, type Person } from "@document-vault/contract";
import {
  ActionCapsule,
  Alert,
  Button,
  ButtonLink,
  ConfirmDialog,
  DateValue,
  DetailList,
  DetailRow,
  Dialog,
  DownloadIcon,
  Hero,
  Menu,
  MenuChecks,
  MenuChoices,
  MenuItem,
  MenuNote,
  MenuSeparator,
  MoreIcon,
  NameDialog,
  PageStage,
  Screen,
  type StagePage,
  showToast,
  TagsInput,
  TitleField,
} from "@document-vault/ui";
import { useParams } from "@solidjs/router";
import { createMemo, createSignal, Errored, For, Show } from "solid-js";
import { type Choices, createChoices } from "../../lib/choices";
import { copyToClipboard } from "../../lib/clipboard";
import { errorMessage } from "../../lib/errors";
import { fileExtension, formatCalendarDay, formatDay, formatFileSize } from "../../lib/format";
import { useLibrarySearch } from "../../lib/library-search";
import { refreshWhile } from "../../lib/poll";
import { useGo } from "../../lib/view-transition";
import { createSavedDocument, type SavedDocument } from "./document.data";
import { DocumentFiles } from "./document-files";
import styles from "./document-page.module.css";

/**
 * One document, over the library: its pages on the left and its details on
 * the right, with the originals to download. The first page is the picture
 * its library card grows into. Every detail is changed where it stands and
 * saved at once.
 */
export function DocumentPage() {
  const params = useParams<{ id: string }>();
  const library = useLibrarySearch();

  return (
    <Errored
      fallback={(error, retry) => (
        <Screen backHref={library.href()} label="Document not available" width="narrow">
          <Hero title="Document not available" line={errorMessage(error())}>
            <Button onClick={() => retry()}>Try again</Button>
          </Hero>
        </Screen>
      )}
    >
      <DocumentView id={params.id ?? ""} />
    </Errored>
  );
}

function DocumentView(props: { id: string }) {
  const library = useLibrarySearch();
  // Read outside any Loading of its own, so opening a document waits on the
  // library until it is here, and the card can grow straight into its first page.
  const data = createSavedDocument(() => props.id);
  const choices = createChoices();
  const document = data.document;
  refreshWhile(
    () => document().files.some((file) => file.preview === "pending" || file.text === "pending"),
    data.saved,
  );

  const [problem, setProblem] = createSignal<string>();
  /** Runs a change, and says why when the vault refuses it. */
  const run = (change: Promise<unknown>) => {
    setProblem(undefined);
    change.catch((error: unknown) => setProblem(errorMessage(error)));
  };

  return (
    <Screen
      backHref={library.href()}
      label={document().title}
      actions={
        <ActionCapsule>
          <MoreMenu data={data} />
          <DownloadButton document={document()} />
        </ActionCapsule>
      }
    >
      <div class={styles.layout}>
        <PageStage pages={stagePages(document())} morph />
        <div class={styles.panel}>
          <h1 class="visually-hidden">{document().title}</h1>
          <Details data={data} choices={choices} run={run} />
          <DocumentFiles data={data} maxUploadBytes={choices.maxUploadBytes()} run={run} />
          <Show when={problem()}>{(message) => <Alert>{message()}</Alert>}</Show>
        </div>
      </div>
    </Screen>
  );
}

/** The title, persons, type, date and tags, each saved as soon as it changes. */
function Details(props: { data: SavedDocument; choices: Choices; run: (change: Promise<unknown>) => void }) {
  const document = () => props.data.document();
  const [title, setTitle] = createSignal(() => document().title);
  const [adding, setAdding] = createSignal<"person" | "type">();
  const personOptions = createMemo(() =>
    props.choices.persons().map((person) => ({ value: person.id, label: person.name })),
  );
  const typeOptions = createMemo(() =>
    props.choices.types().map((type) => ({ value: type.id, label: type.name })),
  );

  function commitTitle(value: string) {
    const next = value.replace(/\s+/g, " ").trim();
    // A title is required: emptied, it goes back to the saved one.
    if (!next) return setTitle(document().title);
    if (next !== document().title) props.run(props.data.update({ title: next }, { title: next }));
  }

  const chooseType = (id: string, name: string) => props.data.update({ typeId: id }, { type: { id, name } });
  const nameOf = (options: readonly { value: string; label: string }[], id: string) =>
    options.find((option) => option.value === id)?.label ?? "";
  const personIds = () => document().persons.map((person) => person.id);
  const personNames = () =>
    document()
      .persons.map((person) => person.name)
      .join(", ");
  /** Saves who the document belongs to; `added` names a person the list does not show yet. */
  const choosePersons = (ids: string[], added?: Person) => {
    const persons = ids
      .map((id) => (id === added?.id ? added : { id, name: nameOf(personOptions(), id) }))
      .sort((a, b) => byName(a.name, b.name));
    return props.data.update({ personIds: ids }, { persons });
  };

  return (
    <>
      <TitleField
        label="Title"
        placeholder="Name this document"
        value={title()}
        onInput={setTitle}
        onCommit={commitTitle}
      />
      <DetailList>
        <DetailRow label={document().persons.length > 1 ? "People" : "Person"}>
          <Menu
            look="value"
            align="start"
            label={`${document().persons.length > 1 ? "People" : "Person"}: ${personNames()}`}
            trigger={<span dir="auto">{personNames()}</span>}
          >
            <MenuChecks
              options={personOptions()}
              value={personIds()}
              onChange={(ids) => props.run(choosePersons(ids))}
            />
            <MenuSeparator />
            <MenuItem onSelect={() => setAdding("person")}>New person…</MenuItem>
          </Menu>
        </DetailRow>
        <DetailRow label="Type">
          <Menu
            look="value"
            align="start"
            label={`Type: ${document().type.name}`}
            trigger={<span dir="auto">{document().type.name}</span>}
          >
            <MenuChoices
              options={typeOptions()}
              value={document().type.id}
              onChange={(id) => props.run(chooseType(id, nameOf(typeOptions(), id)))}
            />
            <MenuSeparator />
            <MenuItem onSelect={() => setAdding("type")}>New type…</MenuItem>
          </Menu>
        </DetailRow>
        <DetailRow label="Date">
          <DateValue
            label="Date on the document"
            value={document().date}
            onChange={(date) => {
              if (date !== document().date) props.run(props.data.update({ date }, { date }));
            }}
            format={formatCalendarDay}
          />
        </DetailRow>
        <DetailRow label="Tags" wrap>
          <TagsInput
            label="Add a tag"
            value={document().tags}
            onChange={(tags) => props.run(props.data.update({ tags }, { tags: [...tags].sort(byName) }))}
          />
        </DetailRow>
      </DetailList>
      <NameDialog
        open={adding() === "person"}
        onOpenChange={(open) => !open && setAdding(undefined)}
        title="New person"
        label="Name"
        submitLabel="Add person"
        maxLength={60}
        onSubmit={async (name) => {
          const id = await props.choices.addPerson(name);
          if (!personIds().includes(id)) await refused(choosePersons([...personIds(), id], { id, name }));
        }}
      />
      <NameDialog
        open={adding() === "type"}
        onOpenChange={(open) => !open && setAdding(undefined)}
        title="New type"
        label="Type"
        submitLabel="Add type"
        onSubmit={async (name) => {
          const id = await props.choices.addType(name);
          await refused(chooseType(id, name));
        }}
      />
    </>
  );
}

/** Every page of every file, in order, and a tile for each file without pictures. */
function stagePages(document: Document): StagePage[] {
  const cover = document.files[0];
  let number = 0;
  return document.files.flatMap((file): StagePage[] => {
    if (file.preview !== "ready" || file.pages === 0) {
      number += 1;
      return [{ key: file.id, alt: file.name, fileName: file.name, note: tileNote(file) }];
    }
    return Array.from({ length: file.pages }, (_, index) => {
      number += 1;
      return {
        key: `${file.id}-${index + 1}`,
        src: fileUrls.page(file.id, index + 1),
        // The library already holds the first page small; it stands in while the full one loads.
        placeholder: file === cover && index === 0 ? fileUrls.thumb(file.id) : undefined,
        alt: `${document.title}, page ${number}`,
        fileName: file.name,
      };
    });
  });
}

function tileNote(file: DocumentFile): string {
  if (file.preview === "pending") return "Preview coming";
  if (file.preview === "failed") return "No preview could be made";
  return `${fileExtension(file.name) || "This"} file, no preview`;
}

/** Download: the original at once, or a choice of files, or all of them, when there are several. */
function DownloadButton(props: { document: Document }) {
  return (
    <Show
      when={props.document.files.length > 1}
      fallback={
        <For each={props.document.files.slice(0, 1)}>
          {(file) => (
            <ButtonLink
              variant="primary"
              icon={<DownloadIcon />}
              compact
              href={fileUrls.original(file.id)}
              download={file.name}
            >
              Download
            </ButtonLink>
          )}
        </For>
      }
    >
      <Menu look="primary" label="Download" trigger={<DownloadIcon />}>
        <For each={props.document.files}>
          {(file) => (
            <MenuItem
              note={formatFileSize(file.size)}
              onSelect={() => download(fileUrls.original(file.id), file.name)}
            >
              {file.name}
            </MenuItem>
          )}
        </For>
        <MenuSeparator />
        {/* The vault names the ZIP after the document. */}
        <MenuItem onSelect={() => download(fileUrls.allFiles(props.document.id), "")}>
          All {props.document.files.length} files
        </MenuItem>
      </Menu>
    </Show>
  );
}

function download(href: string, name: string) {
  const link = Object.assign(document.createElement("a"), { href, download: name });
  document.body.append(link);
  link.click();
  link.remove();
}

function MoreMenu(props: { data: SavedDocument }) {
  const go = useGo();
  const library = useLibrarySearch();
  const [deleting, setDeleting] = createSignal(false);
  const [showingText, setShowingText] = createSignal(false);
  const [text, setText] = createSignal("");
  const document = () => props.data.document();
  const textStatuses = () => document().files.map((file) => file.text);

  async function copyLink() {
    try {
      await copyToClipboard(location.href);
      showToast("Link copied");
    } catch {
      showToast("Could not copy the link");
    }
  }

  /** Loads the text first, so the menu item waits and the panel opens with it. */
  async function showText() {
    try {
      setText(await props.data.text());
      setShowingText(true);
    } catch (error) {
      showToast(errorMessage(error));
    }
  }

  return (
    <>
      <Menu look="icon" label="More" trigger={<MoreIcon />}>
        <MenuNote>
          Added {formatDay(document().createdAt)}
          {document().addedBy ? ` by ${document().addedBy}` : ""}
        </MenuNote>
        <MenuItem onSelect={copyLink}>Copy link</MenuItem>
        <Show when={textStatuses().some((status) => status === "ready" || status === "failed")}>
          <MenuItem onSelect={showText}>Show the text inside</MenuItem>
        </Show>
        <MenuSeparator />
        <MenuItem destructive onSelect={() => setDeleting(true)}>
          Delete document…
        </MenuItem>
      </Menu>
      <TextDialog
        open={showingText()}
        onOpenChange={setShowingText}
        text={text()}
        unread={textStatuses().filter((status) => status === "failed").length}
      />
      <ConfirmDialog
        open={deleting()}
        onOpenChange={setDeleting}
        title={`Delete “${document().title}”?`}
        description="It is removed for everyone, and there is no bin to bring it back from."
        cancelLabel="Keep it"
        confirmLabel="Delete"
        pendingLabel="Deleting"
        onConfirm={async () => {
          await refused(props.data.remove());
          await go(library.href(), { plain: true });
          showToast("Document deleted");
        }}
      />
    </>
  );
}

/**
 * The text the vault read from a document's files, which is what search looks
 * through, to check it and copy it.
 */
function TextDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  text: string;
  /** How many of its files could not be read. */
  unread: number;
}) {
  async function copyText() {
    if (!props.text.trim()) return showToast("There is no text to copy");
    try {
      await copyToClipboard(props.text);
      showToast("Text copied");
    } catch {
      showToast("Could not copy the text");
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      wide
      title="Text inside"
      description={
        props.unread > 0
          ? `Search looks through this text. ${props.unread === 1 ? "One file" : `${props.unread} files`} could not be read.`
          : "Search looks through this text, read from its files."
      }
      cancelLabel="Close"
      submitLabel="Copy"
      onSubmit={copyText}
    >
      <Show when={props.text.trim()} fallback={<p class={styles.noText}>No text was found in its files.</p>}>
        <div class={styles.readText} dir="auto">
          {props.text}
        </div>
      </Show>
    </Dialog>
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

function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}
