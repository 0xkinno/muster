import { Page } from "../components/ui";
import { Markdown } from "../lib/md";
import text from "../generated/findings.md?raw";

export default function Findings() {
  return (<Page title="Findings for the QIE team" kicker="Friction report, written as help"><Markdown text={text.replace(/^# .*\n/, "")} /></Page>);
}
