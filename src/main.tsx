import { render } from "preact";
import { App } from "./ui/App";
import { DiaryApp } from "./ui/Diary";
import { EditorApp } from "./ui/Editor";
import "./ui/app.css";

// The memo window (?editor, tauri.conf.json) and the diary window (?diary, lib.rs) run this same bundle.
render(location.search === "?editor" ? <EditorApp /> : location.search === "?diary" ? <DiaryApp /> : <App />, document.getElementById("root")!);
