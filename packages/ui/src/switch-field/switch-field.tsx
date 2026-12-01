import { Field, FieldLabel } from "@ui-sdk/solid/field";
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch";
import styles from "./switch-field.module.css";

export interface SwitchFieldProps {
  /** What the setting is; it stays the same whether the switch is on or off. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A setting turned on or off, its label beside it. The field connects the label to the switch. */
export function SwitchField(props: SwitchFieldProps) {
  return (
    <Field class={styles.field}>
      <FieldLabel class={styles.label}>{props.label}</FieldLabel>
      <Switch class={styles.switch} checked={props.checked} onCheckedChange={(next) => props.onChange(next)}>
        <SwitchThumb class={styles.thumb} />
      </Switch>
    </Field>
  );
}
