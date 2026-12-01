import { Toast, ToastRegion, ToastTitle, toast } from "@ui-sdk/solid/toast";
import { TickIcon } from "../icons";
import styles from "./toast.module.css";

/** How long a toast stays, in ms. */
const SHOWN_FOR = 2800;

/**
 * Confirms that something happened: "Saved", "Added to the vault", "Link
 * copied". One short line, never an error and never an action. Showing the
 * same line again while it is up restarts it instead of stacking a second one.
 */
export function showToast(message: string) {
  toast.success(message, { id: message, duration: SHOWN_FOR });
}

/** Closes every toast, as when tests start over on a fresh page. */
export function dismissToasts() {
  toast.dismiss();
}

/** Where toasts appear: a pill at the bottom centre. Place it once, at the app's root. */
export function Toasts() {
  return (
    <ToastRegion class={styles.region} side="bottom" align="center" expanded aria-label="Notifications">
      {() => (
        <Toast class={styles.toast}>
          <TickIcon />
          <ToastTitle class={styles.title} />
        </Toast>
      )}
    </ToastRegion>
  );
}
