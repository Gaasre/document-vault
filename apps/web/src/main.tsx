import "@document-vault/ui/styles.css";
import "./boot.css";
import { render } from "@solidjs/web";
import { App } from "./app";

const root = document.getElementById("app");
if (!root) throw new Error("The #app element is missing from index.html");

render(() => <App />, root);
