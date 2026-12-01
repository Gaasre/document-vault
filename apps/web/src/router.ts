import { createRouter } from "@solidjs/router";
import { lazy } from "solid-js";
import { SetupPage } from "./features/auth/setup-page";
import { SignInPage } from "./features/auth/sign-in-page";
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

export const Router = createRouter({
  routes: [
    { path: "/setup", component: SetupPage },
    { path: "/sign-in", component: SignInPage },
    {
      // Everything else is behind sign-in, inside the app's frame.
      path: "/",
      component: AppShell,
      children: [
        { path: "/", component: LibraryPage },
        { path: "/settings", component: SettingsPage },
        { path: "*404", component: NotFoundPage },
      ],
    },
    ...devRoutes,
  ],
});
