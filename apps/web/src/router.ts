import { createRouter } from "@solidjs/router";
import { lazy } from "solid-js";
import { AddPage } from "./features/add/add-page";
import { SetupPage } from "./features/auth/setup-page";
import { SignInPage } from "./features/auth/sign-in-page";
import { DocumentPage } from "./features/document/document-page";
import { LibraryPage } from "./features/library/library-page";
import { SettingsPage } from "./features/settings/settings-page";
import { AppShell, NotFoundPage } from "./features/shell/app-shell";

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

/**
 * The library stays on the page while a document, adding one or settings
 * opens over it, so it keeps its place and a card can grow into its document.
 */
export const Router = createRouter({
  routes: [
    { path: "/setup", component: SetupPage },
    { path: "/sign-in", component: SignInPage },
    ...devRoutes,
    {
      // Everything else is behind sign-in, inside the app's frame.
      path: "/",
      component: AppShell,
      children: [
        {
          path: "/",
          component: LibraryPage,
          children: [
            { path: "/", component: () => null },
            { path: "/new", component: AddPage },
            { path: "/documents/:id", component: DocumentPage },
            { path: "/settings", component: SettingsPage },
            { path: "*404", component: NotFoundPage },
          ],
        },
      ],
    },
  ],
});
