import { createRouter } from "@solidjs/router";
import { lazy } from "solid-js";
import { LibraryPage } from "./features/library/library-page";

/** Routes that exist only in development, such as the component catalog. */
const devRoutes = import.meta.env.DEV
  ? [
      {
        path: "/_ui",
        component: lazy(() =>
          import("./features/dev-ui/dev-ui-page").then((m) => ({ default: m.DevUiPage })),
        ),
      },
    ]
  : [];

export const Router = createRouter({
  routes: [{ path: "/", component: LibraryPage }, ...devRoutes],
});
