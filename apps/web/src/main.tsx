import "@document-vault/ui/styles.css";
import { render } from "@solidjs/web";
import { Loading } from "solid-js";
import { Router } from "./router";

const root = document.getElementById("app");
if (!root) throw new Error("The #app element is missing from index.html");

// The root layout. Lazy routes and async reads below it settle inside this boundary.
render(() => <Router>{(props) => <Loading>{props.children}</Loading>}</Router>, root);
