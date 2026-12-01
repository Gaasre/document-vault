import { type Document, type DocumentFile, fileUrls } from "@document-vault/contract";
import {
  ActionCapsule,
  Button,
  ButtonLink,
  DetailList,
  DetailRow,
  DetailText,
  DetailTitle,
  DownloadIcon,
  FileList,
  type FileListItem,
  Hero,
  IconButton,
  Menu,
  MenuItem,
  MenuNote,
  MoreIcon,
  PageStage,
  Screen,
  type StagePage,
  showToast,
  TagList,
} from "@document-vault/ui";
import { useParams } from "@solidjs/router";
import { createMemo, Errored, For, Show } from "solid-js";
import { api } from "../../lib/api";
import { errorMessage } from "../../lib/errors";
import { fileExtension, formatCalendarDay, formatDay, formatFileSize } from "../../lib/format";
import { useLibrarySearch } from "../../lib/library-search";
import { refreshWhile } from "../../lib/poll";
import styles from "./document-page.module.css";

/**
 * One document, over the library: its pages on the left and its details on
 * the right, with the originals to download. The first page is the picture
 * its library card grows into.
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
  const document = createMemo(() => api.documents.get({ id: props.id }));
  refreshWhile(() => document().files.some((file) => file.preview === "pending"), document);

  return (
    <Screen
      backHref={library.href()}
      label={document().title}
      actions={
        <ActionCapsule>
          <MoreMenu document={document()} />
          <DownloadButton files={document().files} />
        </ActionCapsule>
      }
    >
      <div class={styles.layout}>
        <PageStage pages={stagePages(document())} morph />
        <div class={styles.panel}>
          <DetailTitle>{document().title}</DetailTitle>
          <DetailList>
            <DetailRow label="Person">
              <DetailText>{document().person.name}</DetailText>
            </DetailRow>
            <DetailRow label="Type">
              <DetailText>{document().type.name}</DetailText>
            </DetailRow>
            <DetailRow label="Date">
              <Show when={document().date} fallback={<DetailText unset>None</DetailText>}>
                {(date) => <DetailText>{formatCalendarDay(date())}</DetailText>}
              </Show>
            </DetailRow>
            <DetailRow label="Tags" wrap>
              <Show when={document().tags.length > 0} fallback={<DetailText unset>None</DetailText>}>
                <TagList tags={document().tags} />
              </Show>
            </DetailRow>
          </DetailList>
          <FileList
            label="Files"
            files={document().files.map(fileItem)}
            actions={(item) => (
              <IconButton
                size="sm"
                label={`Download ${item.name}`}
                href={fileUrls.original(item.key)}
                download={item.name}
              >
                <DownloadIcon />
              </IconButton>
            )}
          />
        </div>
      </div>
    </Screen>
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

function fileItem(file: DocumentFile): FileListItem {
  return {
    key: file.id,
    name: file.name,
    thumb: file.preview === "ready" ? fileUrls.thumb(file.id) : undefined,
    meta: [fileExtension(file.name), formatFileSize(file.size)].filter(Boolean).join(", "),
  };
}

/** Download: the original at once, or a choice of files when there are several. */
function DownloadButton(props: { files: readonly DocumentFile[] }) {
  return (
    <Show
      when={props.files.length > 1}
      fallback={
        <For each={props.files.slice(0, 1)}>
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
        <For each={props.files}>
          {(file) => (
            <MenuItem note={formatFileSize(file.size)} onSelect={() => download(file)}>
              {file.name}
            </MenuItem>
          )}
        </For>
      </Menu>
    </Show>
  );
}

function download(file: DocumentFile) {
  const link = Object.assign(document.createElement("a"), {
    href: fileUrls.original(file.id),
    download: file.name,
  });
  document.body.append(link);
  link.click();
  link.remove();
}

function MoreMenu(props: { document: Document }) {
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      showToast("Link copied");
    } catch {
      showToast("Could not copy the link");
    }
  }

  return (
    <Menu look="icon" label="More" trigger={<MoreIcon />}>
      <MenuNote>
        Added {formatDay(props.document.createdAt)}
        {props.document.addedBy ? ` by ${props.document.addedBy}` : ""}
      </MenuNote>
      <MenuItem onSelect={copyLink}>Copy link</MenuItem>
    </Menu>
  );
}
