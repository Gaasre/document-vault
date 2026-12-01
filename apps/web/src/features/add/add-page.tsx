import { MAX_FILES_PER_DOCUMENT } from "@document-vault/contract";
import {
  ActionCapsule,
  AddFilesButton,
  Alert,
  Button,
  CloseIcon,
  DateValue,
  DetailList,
  DetailRow,
  Dialog,
  DropAnywhere,
  FieldGroup,
  FileList,
  type FileListItem,
  Hero,
  IconButton,
  Menu,
  MenuChoices,
  MenuItem,
  MenuSeparator,
  OptionRow,
  PageStage,
  RetryIcon,
  Screen,
  type StagePage,
  shake,
  showToast,
  TagsInput,
  TextField,
  TitleField,
} from "@document-vault/ui";
import { createMemo, createSignal, onSettled, Show } from "solid-js";
import { errorMessage } from "../../lib/errors";
import { fileExtension, formatCalendarDay, formatFileSize, titleFromFileName } from "../../lib/format";
import { takeHandedOffFiles } from "../../lib/hand-off";
import { refreshLibrary } from "../../lib/library-refresh";
import { useLibrarySearch } from "../../lib/library-search";
import { useGo } from "../../lib/view-transition";
import styles from "./add-page.module.css";
import { createDocument, createUploadChoices } from "./upload.data";
import { createUploadQueue, type QueuedFile } from "./upload-queue";

/** The formats the browser can show as a page before the vault has made a preview. */
const PICTURE = /^image\/(jpeg|png|webp|gif|avif)$/;

type Missing = { title?: boolean; person?: boolean; type?: boolean };

/**
 * Adding a document, over the library. First its files, which upload at
 * once; then its details, in the same block a saved document shows. Nothing
 * is saved until "Add to vault".
 */
export function AddPage() {
  const go = useGo();
  const library = useLibrarySearch();
  const choices = createUploadChoices();
  const queue = createUploadQueue();
  const [title, setTitle] = createSignal("");
  const [titleEdited, setTitleEdited] = createSignal(false);
  const [personId, setPersonId] = createSignal<string | null>(null);
  const [typeId, setTypeId] = createSignal<string | null>(null);
  const [date, setDate] = createSignal<string | null>(null);
  const [tags, setTags] = createSignal<string[]>([]);
  const [missing, setMissing] = createSignal<Missing>({});
  const [tooMany, setTooMany] = createSignal(false);
  const [failed, setFailed] = createSignal<string>();
  const [saving, setSaving] = createSignal(false);
  const [newType, setNewType] = createSignal(false);
  let panel: HTMLDivElement | undefined;

  // Pictures of chosen images, made once per file and let go when the screen closes.
  const pictures = new Map<string, string>();
  const pictureOf = (file: QueuedFile) => {
    if (!file.source || !PICTURE.test(file.source.type)) return undefined;
    let url = pictures.get(file.key);
    if (!url) {
      url = URL.createObjectURL(file.source);
      pictures.set(file.key, url);
    }
    return url;
  };

  onSettled(() => {
    const handed = takeHandedOffFiles();
    if (handed.length > 0) addFiles(handed);
    return () => {
      // Uploads still going when the screen closes would only wait a day to be removed.
      queue.stopAll();
      for (const url of pictures.values()) URL.revokeObjectURL(url);
    };
  });

  function addFiles(files: readonly File[]) {
    const room = MAX_FILES_PER_DOCUMENT - queue.files.length;
    const taken = files.slice(0, Math.max(room, 0));
    setTooMany(taken.length < files.length);
    const limit = choices.maxUploadBytes();
    const fitting = taken.filter((file) => {
      if (file.size === 0) queue.refuse(file, "This file is empty");
      else if (file.size > limit) queue.refuse(file, `Larger than ${formatFileSize(limit)}`);
      else return true;
      return false;
    });
    const [first] = fitting;
    if (first && !titleEdited()) setTitle(titleFromFileName(first.name));
    queue.add(fitting);
  }

  const pages = createMemo<StagePage[]>(() =>
    queue.files.map((file) => ({
      key: file.key,
      src: pictureOf(file),
      alt: `${title() || "New document"}, ${file.name}`,
      fileName: file.name,
    })),
  );

  const items = createMemo<FileListItem[]>(() =>
    queue.files.map((file) => ({
      key: file.key,
      name: file.name,
      thumb: pictureOf(file),
      progress: file.status === "uploading" ? file.progress : undefined,
      problem: file.status === "failed" ? (file.error ?? "Upload failed") : undefined,
      meta: [fileExtension(file.name), formatFileSize(file.size)].filter(Boolean).join(", "),
    })),
  );

  const personOptions = createMemo(() =>
    choices.persons().map((person) => ({ value: person.id, label: person.name })),
  );
  const typeOptions = createMemo(() => choices.types().map((type) => ({ value: type.id, label: type.name })));
  const typeName = () => choices.types().find((type) => type.id === typeId())?.name;

  async function save() {
    if (saving()) return;
    const found: Missing = { title: !title().trim(), person: !personId(), type: !typeId() };
    setMissing(found);
    if (found.title || found.person || found.type) {
      const rows = [...(panel?.querySelectorAll("[data-invalid]") ?? [])];
      rows[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
      for (const row of rows) shake(row);
      return;
    }
    if (queue.files.some((file) => file.status === "uploading")) {
      showToast("Still uploading, one moment");
      return;
    }
    if (queue.files.some((file) => file.status === "failed")) {
      setFailed("A file did not upload. Try it again or remove it.");
      return;
    }
    setSaving(true);
    setFailed(undefined);
    try {
      await createDocument({
        title: title().trim(),
        personId: personId() ?? "",
        typeId: typeId() ?? "",
        date: date(),
        tags: tags(),
        fileIds: queue.files.flatMap((file) => (file.uploaded ? [file.uploaded.id] : [])),
      });
    } catch (error) {
      setFailed(errorMessage(error));
      setSaving(false);
      return;
    }
    refreshLibrary();
    scrollTo(0, 0);
    await go("/");
    showToast("Added to the vault");
  }

  return (
    <Screen
      backHref={library.href()}
      label="Add a document"
      actions={
        <Show when={queue.files.length > 0}>
          <ActionCapsule solo>
            <Button variant="primary" pending={saving()} pendingLabel="Adding" onClick={save}>
              Add to vault
            </Button>
          </ActionCapsule>
        </Show>
      }
    >
      <DropAnywhere
        label={queue.files.length > 0 ? "Drop to add" : "Drop to add a document"}
        onFiles={addFiles}
      />
      <Show
        when={queue.files.length > 0}
        fallback={
          <Hero tall title="Drop files here" line="Several files become one document.">
            <PickFiles onFiles={addFiles} />
          </Hero>
        }
      >
        <div class={styles.layout}>
          <PageStage pages={pages()} small />
          <div ref={(element) => (panel = element)} class={styles.panel}>
            <div data-invalid={missing().title ? "" : undefined}>
              <TitleField
                label="Title"
                placeholder="Name this document"
                value={title()}
                invalid={missing().title}
                onInput={(value) => {
                  setTitle(value);
                  setTitleEdited(true);
                  setMissing((now) => ({ ...now, title: false }));
                }}
              />
            </div>
            <DetailList>
              <DetailRow label="Person" invalid={missing().person}>
                <OptionRow
                  label="Person"
                  options={personOptions()}
                  value={personId()}
                  onChange={(id) => {
                    setPersonId(id);
                    setMissing((now) => ({ ...now, person: false }));
                  }}
                  onAdd={choices.addPerson}
                  addLabel="New person"
                />
              </DetailRow>
              <DetailRow label="Type" invalid={missing().type}>
                <Menu
                  look="value"
                  align="start"
                  label={typeName() ? `Type: ${typeName()}` : "Choose a type"}
                  trigger={
                    <span class={styles.choice} data-unset={typeName() ? undefined : ""} dir="auto">
                      {typeName() ?? "Choose"}
                    </span>
                  }
                >
                  <MenuChoices
                    options={typeOptions()}
                    value={typeId()}
                    onChange={(id) => {
                      setTypeId(id);
                      setMissing((now) => ({ ...now, type: false }));
                    }}
                  />
                  <MenuSeparator />
                  <MenuItem onSelect={() => setNewType(true)}>New type…</MenuItem>
                </Menu>
              </DetailRow>
              <DetailRow label="Date">
                <DateValue
                  label="Date on the document"
                  value={date()}
                  onChange={setDate}
                  format={formatCalendarDay}
                />
              </DetailRow>
              <DetailRow label="Tags" wrap>
                <TagsInput label="Add a tag" value={tags()} onChange={setTags} />
              </DetailRow>
            </DetailList>
            <FileList
              label="Files"
              files={items()}
              onMove={(key, to) => queue.move(key, to)}
              actions={(item) => (
                <>
                  <Show
                    when={
                      queue.files.find((file) => file.key === item.key)?.status === "failed" &&
                      queue.files.find((file) => file.key === item.key)?.source
                    }
                  >
                    <IconButton
                      size="sm"
                      label={`Upload ${item.name} again`}
                      onClick={() => queue.retry(item.key)}
                    >
                      <RetryIcon />
                    </IconButton>
                  </Show>
                  <IconButton size="sm" label={`Remove ${item.name}`} onClick={() => queue.remove(item.key)}>
                    <CloseIcon />
                  </IconButton>
                </>
              )}
            />
            <Show when={tooMany()}>
              <Alert>A document holds at most {MAX_FILES_PER_DOCUMENT} files.</Alert>
            </Show>
            <Show when={failed()}>{(message) => <Alert>{message()}</Alert>}</Show>
            <AddFilesButton onFiles={addFiles} />
          </div>
        </div>
      </Show>
      <NewTypeDialog
        open={newType()}
        onOpenChange={setNewType}
        onAdd={async (name) => {
          const id = await choices.addType(name);
          setTypeId(id);
          setMissing((now) => ({ ...now, type: false }));
        }}
      />
    </Screen>
  );
}

/** The first step's one button, which opens the file picker. */
function PickFiles(props: { onFiles: (files: File[]) => void }) {
  let picker: HTMLInputElement | undefined;
  return (
    <>
      <Button variant="primary" size="capsule" onClick={() => picker?.click()}>
        Choose files
      </Button>
      <input
        ref={(element) => {
          picker = element;
        }}
        type="file"
        multiple
        hidden
        aria-label="Choose files"
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = "";
          if (files.length > 0) props.onFiles(files);
        }}
      />
    </>
  );
}

function NewTypeDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (name: string) => Promise<unknown>;
}) {
  const [problem, setProblem] = createSignal<string>();
  const [attempt, setAttempt] = createSignal(0);
  const [pending, setPending] = createSignal(false);

  async function submit(form: HTMLFormElement) {
    const name = String(new FormData(form).get("name") ?? "").trim();
    if (!name) {
      setProblem("Type a name first.");
      setAttempt((count) => count + 1);
      return;
    }
    setPending(true);
    try {
      await props.onAdd(name);
      setProblem(undefined);
      props.onOpenChange(false);
    } catch (error) {
      setProblem(errorMessage(error));
      setAttempt((count) => count + 1);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        setProblem(undefined);
        props.onOpenChange(open);
      }}
      title="New type"
      submitLabel="Add type"
      pending={pending()}
      onSubmit={submit}
    >
      <FieldGroup surface="dialog" error={problem()} attempt={attempt()}>
        <TextField
          label="Type"
          name="name"
          maxLength={40}
          invalid={problem() !== undefined}
          onInput={() => setProblem(undefined)}
        />
      </FieldGroup>
    </Dialog>
  );
}
