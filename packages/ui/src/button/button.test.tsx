import { render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("renders a native button that is not a submit button by default", () => {
    render(() => <Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.dataset.variant).toBe("secondary");
  });

  test("runs its action on click", () => {
    const onClick = vi.fn();
    render(() => <Button onClick={onClick}>Save</Button>);
    screen.getByRole("button", { name: "Save" }).click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  test("ignores presses while disabled", () => {
    const onClick = vi.fn();
    render(() => (
      <Button disabled onClick={onClick}>
        Save
      </Button>
    ));
    const button = screen.getByRole("button", { name: "Save" });
    button.click();
    expect(onClick).not.toHaveBeenCalled();
    expect(button.hasAttribute("data-disabled")).toBe(true);
  });

  test("stays pending while its action runs, then accepts presses again", async () => {
    let finish = () => {};
    const onClick = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(() => <Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });

    button.click();
    await vi.waitFor(() => expect(button.hasAttribute("data-pending")).toBe(true));
    button.click();
    expect(onClick).toHaveBeenCalledOnce();

    finish();
    await vi.waitFor(() => expect(button.hasAttribute("data-pending")).toBe(false));
  });
});
