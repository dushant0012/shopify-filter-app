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

// Placeholder shown while a page loads: a title, a toolbar row and a list of rows,
// so the layout is already visible before the real data arrives.
function PageSkeleton() {
  const bar = (width, height, extra = {}) => ({ width, height, borderRadius: "8px", background: "#eef2f6", ...extra });
  return (
    <div aria-hidden="true" style={{ padding: "24px 32px", maxWidth: "1200px", margin: "0 auto" }}>
      <div style={bar("260px", "28px", { marginBottom: "24px" })} />
      <div style={{ display: "flex", gap: "12px", marginBottom: "20px" }}>
        {[0, 1, 2].map(index => <div key={index} style={bar("120px", "36px")} />)}
      </div>
      {[0, 1, 2, 3, 4, 5].map(index => (
        <div key={index} style={{ height: "56px", borderRadius: "10px", background: "#f5f7fa", border: "1px solid #eef2f6", marginBottom: "10px" }} />
      ))}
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
          <PageSkeleton />
        </div>
      )}
      {!changingPage && mutation && (
        <div role="status" aria-live="polite" style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.82)", zIndex: 9999 }}>
          <LoadingSpinner text={mutationLabel(mutation)} size="50px" />
        </div>
      )}
      <div style={{ visibility: changingPage ? "hidden" : "visible" }} inert={changingPage ? "" : undefined}>
        {children}
      </div>
    </div>
  );
}
