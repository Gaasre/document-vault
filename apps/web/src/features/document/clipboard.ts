/**
 * Puts text on the clipboard. Browsers offer the Clipboard API only on HTTPS
 * and localhost, and at home the vault is usually opened at a plain-HTTP
 * address (LOCAL_URL). There the older copy command still works, but only
 * while the press that asked for it is being handled, so the text must be at
 * hand when it is called.
 */
export async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return;
  }
  if (!copyWithCommand(text)) throw new Error("The browser refused to copy");
}

/** The copy command, which puts on the clipboard what its copy event hands it. */
function copyWithCommand(text: string): boolean {
  // Safari runs the command only when something is selected, so a hidden mark is.
  const mark = document.createElement("span");
  mark.textContent = " ";
  mark.style.cssText = "position: fixed; top: 0; opacity: 0; user-select: text; -webkit-user-select: text";
  // Inside the focused part, such as an open dialog, which may keep the rest of the page from being selected.
  (document.activeElement?.closest("[role=dialog], [role=menu]") ?? document.body).append(mark);
  const selection = getSelection();
  const range = document.createRange();
  range.selectNodeContents(mark);
  selection?.removeAllRanges();
  selection?.addRange(range);

  const put = (event: ClipboardEvent) => {
    event.clipboardData?.setData("text/plain", text);
    event.preventDefault();
  };
  document.addEventListener("copy", put);
  try {
    return document.execCommand("copy");
  } finally {
    document.removeEventListener("copy", put);
    selection?.removeAllRanges();
    mark.remove();
  }
}
