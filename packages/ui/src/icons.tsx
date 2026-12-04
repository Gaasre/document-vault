/**
 * The app's line icons, drawn for it rather than taken from a library: thin
 * strokes in the text colour, round caps and joins. Every one is hidden from
 * screen readers, so the control around it carries the name.
 *
 * The few that move mark their moving part with `data-part`, and the
 * component using the icon animates that part in its own stylesheet.
 */

import type { JSX } from "@solidjs/web";

function Line(props: { size: number; stroke: number; children: JSX.Element }) {
  return (
    <svg
      width={props.size}
      height={props.size}
      viewBox={`0 0 ${props.size} ${props.size}`}
      fill="none"
      stroke="currentColor"
      stroke-width={props.stroke}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

/** A magnifier. Its `data-part="lens"` is the whole drawing, for a tilt. */
export function SearchIcon() {
  return (
    <Line size={18} stroke={1.7}>
      <circle cx="8" cy="8" r="4.6" />
      <path d="m11.5 11.5 3.5 3.5" />
    </Line>
  );
}

/** A cross, 12px, for clearing a field. */
export function CloseIcon() {
  return (
    <Line size={12} stroke={1.7}>
      <path d="m3 3 6 6M9 3 3 9" />
    </Line>
  );
}

/** A small cross, 10px, on tags and filter tokens. */
export function SmallCloseIcon() {
  return (
    <Line size={10} stroke={1.5}>
      <path d="m2.5 2.5 5 5M7.5 2.5l-5 5" />
    </Line>
  );
}

/** A plus, 16px. */
export function PlusIcon() {
  return (
    <Line size={16} stroke={1.7}>
      <path d="M8 3v10M3 8h10" />
    </Line>
  );
}

/** A small plus, 12px, inside chips and value rows. */
export function SmallPlusIcon() {
  return (
    <Line size={12} stroke={1.6}>
      <path d="M6 2.5v7M2.5 6h7" />
    </Line>
  );
}

/** The plus in the island, 18px. */
export function AddIcon() {
  return (
    <Line size={18} stroke={1.8}>
      <path d="M9 3.5v11M3.5 9h11" />
    </Line>
  );
}

/** A chevron pointing back, for the Back capsule. */
export function BackIcon() {
  return (
    <Line size={16} stroke={1.7}>
      <path d="M9.5 3.5 5 8l4.5 4.5" />
    </Line>
  );
}

/** A chevron pointing forward, for a row that opens a list of its own. */
export function ForwardIcon() {
  return (
    <Line size={14} stroke={1.6}>
      <path d="m5.5 3.5 3.5 3.5-3.5 3.5" />
    </Line>
  );
}

/** Three dots, for a menu of more actions. */
export function MoreIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
      <circle cx="4" cy="9" r="1.5" />
      <circle cx="9" cy="9" r="1.5" />
      <circle cx="14" cy="9" r="1.5" />
    </svg>
  );
}

/** An arrow into a tray. Its arrow, `data-part="arrow"`, dips once when pressed. */
export function DownloadIcon() {
  return (
    <Line size={16} stroke={1.7}>
      <g data-part="arrow">
        <path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5" />
      </g>
      <path d="M3 13.5h10" />
    </Line>
  );
}

/** A check mark, for the chosen row of a menu. */
export function CheckIcon() {
  return (
    <Line size={14} stroke={1.8}>
      <path d="m3 7.5 2.8 2.8L11 4.5" />
    </Line>
  );
}

/** A check mark that draws itself, `data-part="draw"`, for a toast. */
export function TickIcon() {
  return (
    <Line size={16} stroke={1.9}>
      <path data-part="draw" pathLength="1" d="m3.5 8.5 3 3 6-7" />
    </Line>
  );
}

/** An eye. A slash, `data-part="slash"`, draws across it and the pupil, `data-part="pupil"`, shrinks. */
export function EyeIcon() {
  return (
    <Line size={18} stroke={1.5}>
      <path d="M1.9 9s2.6-4.6 7.1-4.6S16.1 9 16.1 9s-2.6 4.6-7.1 4.6S1.9 9 1.9 9Z" />
      <circle data-part="pupil" cx="9" cy="9" r="2.1" />
      <path data-part="slash" pathLength="1" d="m3.4 3.4 11.2 11.2" />
    </Line>
  );
}

/** Two sheets, one in front of the other, for copying. */
export function CopyIcon() {
  return (
    <Line size={16} stroke={1.6}>
      <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2" />
      <path d="M10.5 3.6A1.8 1.8 0 0 0 8.8 2H3.8A1.8 1.8 0 0 0 2 3.8v5a1.8 1.8 0 0 0 1.6 1.7" />
    </Line>
  );
}

/** A sheet with a grid, for a file that has no picture. */
export function SheetIcon() {
  return (
    <Line size={48} stroke={2}>
      <rect x="8" y="10" width="38" height="34" rx="5" />
      <path d="M8 21h38M8 32h38M21 10v34" />
    </Line>
  );
}

/** A page with a folded corner, for a file in a list. */
export function FileIcon() {
  return (
    <Line size={18} stroke={1.4}>
      <path d="M5 2.5h5l3.5 3.5v9.5H5z" />
      <path d="M10 2.5V6h3.5" />
    </Line>
  );
}

/** Two sheets, one behind the other, for a document of several files. */
export function StackIcon() {
  return (
    <Line size={13} stroke={1.5}>
      <rect x="1.5" y="3.5" width="7.5" height="8" rx="1.6" />
      <path d="M4.5 1.5h5.4a1.6 1.6 0 0 1 1.6 1.6V9" />
    </Line>
  );
}

/** A circling arrow, for trying an upload again. */
export function RetryIcon() {
  return (
    <Line size={16} stroke={1.6}>
      <path d="M12.8 6.2A5 5 0 1 0 13 9.6" />
      <path d="M13.2 2.8v3.6H9.6" />
    </Line>
  );
}
