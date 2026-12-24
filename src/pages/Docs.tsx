import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Text } from "../components/Text";
import { useT, type MessageKey } from "../i18n";

const API = (import.meta.env?.VITE_API as string | undefined)?.replace(/\/api\/?$/, "") || "https://disciplr-api.vercel.app";

// Verbatim technical content: never passed through `t()`.
const API_SNIPPET = `curl ${API}/api/vaults\ncurl ${API}/api/stats`;
const SETUP_SNIPPET = `npm install\nVITE_API=${API}/api npm run dev`;

const COPY_FEEDBACK_MS = 2000;

const card = { padding: "16px 20px", border: "1px solid var(--border, #8883)", borderRadius: 12, margin: "12px 0" } as const;
const underline = { textDecoration: "underline" } as const;

const internalLink = (to: string) => (text: string) => <Link to={to} style={underline}>{text}</Link>;
const externalLink = (href: string) => (text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer" style={underline}>{text}</a>
);

/** Inline markup available to `docs.*` messages as `<name>text</name>`. */
const TAGS: Record<string, (text: string) => ReactNode> = {
  b: (text) => <b>{text}</b>,
  i: (text) => <i>{text}</i>,
  createLink: internalLink("/vaults/create"),
  dashboardLink: internalLink("/dashboard"),
  vaultsLink: internalLink("/vaults"),
  transactionsLink: internalLink("/transactions"),
  verifierLink: internalLink("/verifier"),
  analyticsLink: internalLink("/analytics"),
  helpLink: internalLink("/help"),
  specLink: externalLink(`${API}/api/openapi.json`),
};

/** Untranslated content available to `docs.*` messages as `{name}`. */
const VERBATIM: Record<string, ReactNode> = {
  envVar: <code>VITE_API</code>,
  apiUrl: externalLink(API)(API),
};

/** Renders a whole-paragraph message, so translators can reorder its links and code. */
function RichMessage({ id }: { id: MessageKey }) {
  const message = useT()(id);
  const nodes: ReactNode[] = [];
  let end = 0;
  for (const match of message.matchAll(/<(\w+)>(.*?)<\/\1>|\{(\w+)\}/g)) {
    const [raw, tag, text, name] = match;
    nodes.push(message.slice(end, match.index));
    nodes.push(<Fragment key={match.index}>{tag ? (TAGS[tag]?.(text) ?? text) : (VERBATIM[name] ?? raw)}</Fragment>);
    end = match.index + raw.length;
  }
  nodes.push(message.slice(end));
  return <>{nodes}</>;
}

/** Code block with a copy button whose result is announced politely. */
function Snippet({ code, copyLabel }: { code: string; copyLabel: MessageKey }) {
  const t = useT();
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(code);
      setFeedback("copied");
    } catch {
      setFeedback("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(null), COPY_FEEDBACK_MS);
  };

  return (
    <>
      <pre style={{ overflow: "auto", padding: 12, borderRadius: 8, background: "#00000020" }}>{code}</pre>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, margin: "8px 0" }}>
        <button
          type="button"
          onClick={copy}
          style={{ padding: "6px 12px", border: "1px solid var(--border)", borderRadius: 8, background: "var(--surface)", color: "var(--text)", cursor: "pointer" }}
        >
          {t(copyLabel)}
        </button>
        <span role="status" aria-live="polite">{feedback && t(`docs.copy.${feedback}`)}</span>
      </div>
    </>
  );
}

/** In-app documentation: concept, walkthrough, API and setup. */
export default function Docs() {
  const t = useT();
  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "var(--spacing-4)" }}>
      <Text role="title" as="h1">{t("docs.title")}</Text>
      <p style={{ color: "var(--muted)" }}>{t("docs.intro")}</p>

      <h2>{t("docs.howItWorks.title")}</h2>
      <ol>
        <li><RichMessage id="docs.howItWorks.connect" /></li>
        <li><RichMessage id="docs.howItWorks.create" /></li>
        <li><RichMessage id="docs.howItWorks.validate" /></li>
        <li><RichMessage id="docs.howItWorks.cancel" /></li>
      </ol>

      <h2>{t("docs.pages.title")}</h2>
      <div style={card}><RichMessage id="docs.pages.dashboard" /></div>
      <div style={card}><RichMessage id="docs.pages.vaults" /></div>
      <div style={card}><RichMessage id="docs.pages.transactions" /></div>
      <div style={card}><RichMessage id="docs.pages.verifier" /></div>
      <div style={card}><RichMessage id="docs.pages.analytics" /></div>

      <h2>{t("docs.api.title")}</h2>
      <p><RichMessage id="docs.api.body" /></p>
      <p>
        Need an API key for authenticated endpoints?{" "}
        <Link to="/settings/api-keys" style={underline}>
          Manage API keys
        </Link>
        .
      </p>
      <Snippet code={API_SNIPPET} copyLabel="docs.copy.api" />

      <h2>{t("docs.runLocally.title")}</h2>
      <Snippet code={SETUP_SNIPPET} copyLabel="docs.copy.setup" />
      <p><RichMessage id="docs.runLocally.offline" /></p>

      <h2>{t("docs.demo.title")}</h2>
      <p>{t("docs.demo.body")}</p>
    </div>
  );
}
