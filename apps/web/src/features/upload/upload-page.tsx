import { MAX_FILES_PER_DOCUMENT } from "@document-vault/contract";
import {
  Alert,
  Button,
  ButtonLink,
  ChoiceField,
  FileDrop,
  type FileRefusal,
  ProgressBar,
  TagsField,
  TextField,
} from "@document-vault/ui";
import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal, For, Loading, Match, onSettled, Show, Switch } from "solid-js";
import { createFormSubmit } from "../../lib/form";
import { formatFileSize, titleFromFileName } from "../../lib/format";
import { createDocument, createUploadChoices } from "./upload.data";
import styles from "./upload-page.module.css";
import { createUploadQueue, type QueuedFile } from "./upload-queue";

/**
 * Adding a document: files upload as soon as they are chosen, while the
 * details are filled in. Saving needs a title, a person, a type and at least
 * one uploaded file.
 */
export function UploadPage() {
  return (
    <main class={styles.page}>
      <div class={styles.heading}>
        <h1 class={styles.title}>Add a document</h1>
        <p class={styles.muted}>One paper, in one or more files, such as the front and back of a card.</p>
      </div>
      <Loading fallback={<p class={styles.muted}>Loading…</p>}>
        <UploadForm />
      </Loading>
    </main>
  );
}

function UploadForm() {
  const navigate = useNavigate();
  const choices = createUploadChoices();
  const queue = createUploadQueue();
  const [refused, setRefused] = createSignal<string[]>([]);
  const [title, setTitle] = createSignal("");
  const [titleEdited, setTitleEdited] = createSignal(false);
  const [personId, setPersonId] = createSignal<string | null>(null);
  const [typeId, setTypeId] = createSignal<string | null>(null);
  const [date, setDate] = createSignal("");
  const [tags, setTags] = createSignal<string[]>([]);
  const [problems, setProblems] = createSignal<{ files?: string; person?: string; type?: string }>({});

  const personOptions = createMemo(() =>
    choices.persons().map((person) => ({ value: person.id, label: person.name })),
  );
  const typeOptions = createMemo(() => choices.types().map((type) => ({ value: type.id, label: type.name })));

  // Uploads still going when the page closes would only wait a day to be removed.
  onSettled(() => () => queue.stopAll());

  function addFiles(files: File[]) {
    const room = MAX_FILES_PER_DOCUMENT - queue.files.length;
    const taken = files.slice(0, Math.max(room, 0));
    setRefused(
      taken.length < files.length ? [`A document holds at most ${MAX_FILES_PER_DOCUMENT} files.`] : [],
    );
    const [first] = taken;
    if (first && !titleEdited() && title() === "") setTitle(titleFromFileName(first.name));
    queue.add(taken);
    setProblems((current) => ({ ...current, files: undefined }));
  }

  function refuse(files: FileRefusal[]) {
    const limit = formatFileSize(choices.maxUploadBytes());
    setRefused(
      files.map(({ file, tooLarge }) =>
        tooLarge
          ? `“${file.name}” is larger than ${limit}, the most the vault takes.`
          : `“${file.name}” is empty.`,
      ),
    );
  }

  const submit = createFormSubmit(async () => {
    const files = queue.files;
    const found = {
      files: files.length === 0 ? "Add at least one file." : undefined,
      person: personId() ? undefined : "Choose who or what the document is about.",
      type: typeId() ? undefined : "Choose a type.",
    };
    setProblems(found);
    if (found.files || found.person || found.type) return "Some details are missing.";
    if (files.some((file) => file.status === "failed"))
      return "A file did not upload. Try it again or remove it.";
    if (files.some((file) => file.status === "uploading")) return "Wait until every file is uploaded.";

    const created = await createDocument({
      title: title().trim(),
      personId: personId() ?? "",
      typeId: typeId() ?? "",
      date: date() || null,
      tags: tags(),
      fileIds: files.flatMap((file) => (file.uploaded ? [file.uploaded.id] : [])),
    });
    navigate(`/documents/${encodeURIComponent(created.id)}`);
  });

  return (
    <form class={styles.form} onSubmit={submit.onSubmit} aria-label="New document">
      <section class={styles.section} aria-labelledby="files-title">
        <h2 id="files-title" class={styles.sectionTitle}>
          Files
        </h2>
        <FileDrop
          title="Drop files here"
          buttonLabel="Choose files"
          hint={`PDF, JPG, PNG and HEIC files get a preview. Each file can be up to ${formatFileSize(choices.maxUploadBytes())}.`}
          maxSize={choices.maxUploadBytes()}
          onFiles={addFiles}
          onRefuse={refuse}
        />
        <Show when={refused().length > 0}>
          <Alert>
            <ul class={styles.plainList}>
              <For each={refused()}>{(message) => <li>{message}</li>}</For>
            </ul>
          </Alert>
        </Show>
        <Show when={problems().files}>{(message) => <p class={styles.problem}>{message()}</p>}</Show>
        <Show when={queue.files.length > 0}>
          <ol class={styles.files} aria-label="Files to add">
            <For each={queue.files} keyed={(file) => file.key}>
              {(file, index) => (
                <FileRow
                  file={file()}
                  first={index() === 0}
                  last={index() === queue.files.length - 1}
                  onMove={(offset) => queue.move(file().key, offset)}
                  onRemove={() => queue.remove(file().key)}
                  onRetry={() => queue.retry(file().key)}
                />
              )}
            </For>
          </ol>
        </Show>
      </section>

      <section class={styles.section} aria-labelledby="details-title">
        <h2 id="details-title" class={styles.sectionTitle}>
          Details
        </h2>
        <TextField
          label="Title"
          name="title"
          required
          maxLength={200}
          value={title()}
          onInput={(value) => {
            setTitle(value);
            setTitleEdited(true);
          }}
        />
        <ChoiceField
          label="Person"
          description="Who or what it is about: someone in the household, the car, the flat."
          placeholder="Choose or add a person"
          options={personOptions()}
          value={personId()}
          onChange={(value) => {
            setPersonId(value);
            setProblems((current) => ({ ...current, person: undefined }));
          }}
          onCreate={choices.addPerson}
          error={problems().person}
        />
        <ChoiceField
          label="Type"
          placeholder="Choose or add a type"
          options={typeOptions()}
          value={typeId()}
          onChange={(value) => {
            setTypeId(value);
            setProblems((current) => ({ ...current, type: undefined }));
          }}
          onCreate={choices.addType}
          error={problems().type}
        />
        <TextField
          label="Date"
          name="date"
          type="date"
          description="Optional. The date on the paper, such as a letter's."
          value={date()}
          onInput={setDate}
        />
        <TagsField
          label="Tags"
          description="Optional. Words to find it by later, such as “car purchase” or “tax 2025”."
          placeholder="Add a tag"
          value={tags()}
          onChange={setTags}
          suggestions={choices.tags()}
        />
      </section>

      <Show when={submit.error()}>{(message) => <Alert>{message()}</Alert>}</Show>
      <div class={styles.actions}>
        <Button type="submit" variant="primary" pending={submit.pending()} pendingLabel="Saving">
          Save document
        </Button>
        <ButtonLink href="/">Cancel</ButtonLink>
      </div>
    </form>
  );
}

function FileRow(props: {
  file: QueuedFile;
  first: boolean;
  last: boolean;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
  onRetry: () => void;
}) {
  return (
    <li class={styles.file}>
      <div class={styles.fileLine}>
        <div class={styles.fileName}>
          <span class={styles.name}>{props.file.name}</span>
          <span class={styles.muted}>{formatFileSize(props.file.size)}</span>
        </div>
        <div class={styles.fileActions}>
          <Button
            aria-label={`Move ${props.file.name} up`}
            disabled={props.first}
            onClick={() => props.onMove(-1)}
          >
            ↑
          </Button>
          <Button
            aria-label={`Move ${props.file.name} down`}
            disabled={props.last}
            onClick={() => props.onMove(1)}
          >
            ↓
          </Button>
          <Button aria-label={`Remove ${props.file.name}`} onClick={() => props.onRemove()}>
            Remove
          </Button>
        </div>
      </div>
      <Switch>
        <Match when={props.file.status === "uploading"}>
          <ProgressBar
            label={`Uploading ${props.file.name}`}
            value={props.file.progress === null ? null : Math.round(props.file.progress * 100)}
          />
        </Match>
        <Match when={props.file.status === "failed"}>
          <div class={styles.failed}>
            <p class={styles.problem}>{props.file.error}</p>
            <Button aria-label={`Upload ${props.file.name} again`} onClick={() => props.onRetry()}>
              Try again
            </Button>
          </div>
        </Match>
        <Match when={props.file.status === "uploaded"}>
          <p class={styles.muted}>Uploaded</p>
        </Match>
      </Switch>
    </li>
  );
}
