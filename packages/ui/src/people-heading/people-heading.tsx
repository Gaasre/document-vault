import { For } from "solid-js";
import styles from "./people-heading.module.css";

export interface HeadingPerson {
  /** null for "Everyone". */
  id: string | null;
  name: string;
  /** How many documents are theirs within the search and filters. */
  count: number;
}

export interface PeopleHeadingProps {
  /** "Everyone" first, then each person, in the order of the People list. */
  people: readonly HeadingPerson[];
  /** The chosen person's id, or null for everyone. */
  chosen: string | null;
  onChoose: (id: string | null) => void;
}

/**
 * The library's title is the household: "Everyone" and each person, set
 * large. One press shows only that person's documents. A small count follows
 * the chosen name, and every name on hover; a name with nothing to show fades.
 */
export function PeopleHeading(props: PeopleHeadingProps) {
  return (
    <nav class={styles.people} aria-label="Whose documents">
      <For each={props.people} keyed={(person) => person.id ?? ""}>
        {(person) => (
          <button
            type="button"
            class={styles.person}
            aria-pressed={person().id === props.chosen ? "true" : "false"}
            data-empty={person().count === 0 && person().id !== props.chosen ? "" : undefined}
            onClick={() => props.onChoose(person().id)}
            dir="auto"
          >
            {person().name}
            <sup class={styles.count}>{person().count}</sup>
          </button>
        )}
      </For>
    </nav>
  );
}
