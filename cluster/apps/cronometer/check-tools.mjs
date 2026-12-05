// Startup probe: the allow-list (CRONOMETER_MCP_TOOLS) is checked by the stdio
// child that supergateway spawns per session, so /healthz stays 200 when it
// is wrong. Open a session and require tools/list to be exactly the list.
const url = "http://127.0.0.1:8080/mcp";
const want = process.env.CRONOMETER_MCP_TOOLS.split(",").map((s) => s.trim()).sort();
const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };

async function rpc(body) {
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${body.method}: HTTP ${res.status}`);
  const sid = res.headers.get("mcp-session-id");
  if (sid) headers["mcp-session-id"] = sid;
  if (body.id === undefined) return null;
  const text = await res.text();
  const json = res.headers.get("content-type").startsWith("text/event-stream")
    ? text.split("\n").filter((l) => l.startsWith("data:")).map((l) => JSON.parse(l.slice(5))).find((m) => m.id === body.id)
    : JSON.parse(text);
  if (!json || json.error) throw new Error(`${body.method}: ${JSON.stringify(json?.error)}`);
  return json.result;
}

let status = 1;
try {
  const init = await rpc({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "startup-probe", version: "1" } },
  });
  headers["mcp-protocol-version"] = init.protocolVersion;
  await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
  const { tools } = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const got = tools.map((t) => t.name).sort();
  if (JSON.stringify(got) === JSON.stringify(want)) status = 0;
  else console.error(`tools/list ${got.join(",")} != CRONOMETER_MCP_TOOLS ${want.join(",")}`);
} catch (e) {
  console.error(String(e));
} finally {
  if (headers["mcp-session-id"]) await fetch(url, { method: "DELETE", headers }).catch(() => {});
}
process.exit(status);
