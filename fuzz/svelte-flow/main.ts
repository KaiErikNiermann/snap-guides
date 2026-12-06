// The page the Svelte Flow fuzz spec explores: a board of nodes that drag,
// resize and turn through the xyflow-svelte adapter.
import "@xyflow/svelte/dist/style.css";
import { mount } from "svelte";
import App from "./App.svelte";

const target = document.querySelector("#board");
if (target) mount(App, { target });
