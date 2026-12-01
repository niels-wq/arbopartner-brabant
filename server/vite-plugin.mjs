import { handleChatMessage } from "./chat-ai.mjs";
import { handleApi } from "./forms.mjs";
import { legacyPath } from "./redirect.mjs";

export function formApiPlugin() {
  return {
    name: "arbopartner-form-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
        const legacy = legacyPath(url.pathname, url.search);
        if (legacy) {
          res.writeHead(301, { location: legacy });
          res.end();
          return;
        }
        if (url.pathname === "/api/chat/message") {
          await handleChatMessage(req, res);
          return;
        }
        if (url.pathname === "/api/ad-advies" || url.pathname === "/api/ad-advies-pdf") {
          const { handleAdRoute } = await import("./ad-advies.mjs");
          await handleAdRoute(req, res);
          return;
        }
        const handled = await handleApi(req, res);
        if (!handled) next();
      });
    },
  };
}
