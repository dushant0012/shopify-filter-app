import { useFetchers, useLocation, useNavigation } from "react-router";
import LoadingSpinner from "./LoadingSpinner";

const isMutation = request => request.state !== "idle" &&
  request.formMethod && request.formMethod.toUpperCase() !== "GET" &&
  !["search", "lookup", "preview"].includes(String(request.formData?.get("intent") || "").toLowerCase());

function mutationLabel(request) {
  const intent = String(request.formData?.get("intent") || request.formData?.get("actionType") || "").toLowerCase();
  if (intent.includes("delete") || intent.includes("remove")) return "Deleting rule...";
  if (intent.includes("duplicate")) return "Duplicating rule...";
  return "Saving changes...";
}

// Pages whose content is a grid of tiles (dashboard and hub pages).
const CARD_PAGES = new Set(["/app", "/app/collections", "/app/filters", "/app/search", "/app/settings", "/app/upgrade"]);
// Pages whose content is labelled form sections.
const FORM_PREFIXES = ["/app/settings/", "/app/filters/settings", "/app/search/settings", "/app/filters/size-mapping"];

// Picks the skeleton that matches the page being opened.
export function skeletonKindFor(pathname = "") {
  const path = pathname.replace(/\/+$/, "") || "/app";
  if (CARD_PAGES.has(path)) return "cards";
  if (path.startsWith("/app/analytics")) return "analytics";
  if (FORM_PREFIXES.some(prefix => path.startsWith(prefix))) return "form";
  return "table";
}

const block = (style) => <div style={{ background: "#eef2f6", borderRadius: "8px", ...style }} />;

const TABLE_COLUMNS = "minmax(180px, 2fr) repeat(4, minmax(90px, 1fr))";

function HeaderSkeleton() {
  return (
    <div style={{ marginBottom: "24px" }}>
      {block({ width: "260px", height: "28px", marginBottom: "10px" })}
      {block({ width: "420px", height: "14px" })}
    </div>
  );
}

function CardsSkeleton({ count, columns, height }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: "16px" }}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} style={{ background: "#fff", border: "1px solid #e8edf2", borderRadius: "14px", padding: "20px", height, display: "flex", flexDirection: "column", gap: "12px" }}>
          {block({ height: "13px", width: "55%" })}
          {block({ height: "30px", width: "38%" })}
        </div>
      ))}
    </div>
  );
}

function TableSkeleton() {
  return (
    <div>
      <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
        {block({ width: "240px", height: "36px" })}
        {block({ width: "120px", height: "36px" })}
      </div>
      <div style={{ border: "1px solid #e8edf2", borderRadius: "12px", overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: TABLE_COLUMNS, gap: "16px", padding: "14px 16px", background: "#f8fafc" }}>
          {Array.from({ length: 5 }, (_, index) => <div key={index}>{block({ height: "12px", width: "65%" })}</div>)}
        </div>
        {Array.from({ length: 8 }, (_, row) => (
          <div key={row} style={{ display: "grid", gridTemplateColumns: TABLE_COLUMNS, gap: "16px", padding: "16px", borderTop: "1px solid #eef2f6", alignItems: "center" }}>
            {Array.from({ length: 5 }, (_, column) => <div key={column}>{block({ height: "14px", width: column === 0 ? "80%" : "55%" })}</div>)}
          </div>
        ))}
      </div>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div style={{ maxWidth: "720px" }}>
      {[0, 1].map(section => (
        <div key={section} style={{ marginBottom: "32px" }}>
          {block({ width: "180px", height: "18px", marginBottom: "18px" })}
          {[0, 1, 2, 3].map(field => (
            <div key={field} style={{ marginBottom: "16px" }}>
              {block({ width: "120px", height: "12px", marginBottom: "8px" })}
              {block({ width: "100%", height: "40px" })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div>
      <CardsSkeleton count={4} columns={4} height="96px" />
      <div style={{ marginTop: "20px", background: "#fff", border: "1px solid #e8edf2", borderRadius: "14px", padding: "20px", height: "300px" }}>
        {block({ width: "200px", height: "16px", marginBottom: "20px" })}
        {block({ width: "100%", height: "220px" })}
      </div>
    </div>
  );
}

function PageSkeleton({ kind }) {
  const content = {
    cards: <CardsSkeleton count={6} columns={3} height="120px" />,
    table: <TableSkeleton />,
    form: <FormSkeleton />,
    analytics: <AnalyticsSkeleton />,
  }[kind] || <TableSkeleton />;

  return (
    <div aria-hidden="true" style={{ padding: "24px 32px", maxWidth: "1200px", margin: "0 auto" }}>
      <HeaderSkeleton />
      {content}
    </div>
  );
}

export default function AdminLoadingBoundary({ children }) {
  const location = useLocation();
  const navigation = useNavigation();
  const fetchers = useFetchers();
  const changingPage = navigation.state === "loading" && Boolean(navigation.location) &&
    navigation.location.pathname !== location.pathname;
  const mutation = [navigation, ...fetchers].find(isMutation);
  const busy = changingPage || Boolean(mutation);

  return (
    <div style={{ position: "relative" }} aria-busy={busy}>
      {changingPage && (
        <div role="status" aria-live="polite" aria-label="Loading page" style={{ position: "fixed", inset: 0, background: "#fff", zIndex: 9999, overflowY: "auto" }}>
          <PageSkeleton kind={skeletonKindFor(navigation.location.pathname)} />
        </div>
      )}
      {!changingPage && mutation && (
        <div role="status" aria-live="polite" style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.82)", zIndex: 9999 }}>
          <LoadingSpinner text={mutationLabel(mutation)} size="50px" />
        </div>
      )}
      <div style={{ visibility: changingPage ? "hidden" : "visible" }}>
        {children}
      </div>
    </div>
  );
}
