// Proxy HTTPS local → servidor de desarrollo (http://localhost:3100).
// Permite abrir la app desde el celular por https://<IP>:3443 y usar la cámara (exige HTTPS).
// Certificado autofirmado de scripts/dev-cert.sh: el celular pedirá aceptarlo la primera vez.
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import https from "node:https";
import http from "node:http";
import net from "node:net";

const TARGET = Number(process.env.TARGET_PORT ?? 3100);
const PORT = Number(process.env.PORT ?? 3443);
if (!existsSync(".certs/cert.pem")) execSync("bash scripts/dev-cert.sh", { stdio: "inherit" });
const tls = { key: readFileSync(".certs/key.pem"), cert: readFileSync(".certs/cert.pem") };

const server = https.createServer(tls, (req, res) => {
  const up = http.request({ host: "127.0.0.1", port: TARGET, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https" } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on("error", () => { res.writeHead(502); res.end("El servidor de desarrollo (puerto " + TARGET + ") no responde."); });
  req.pipe(up);
});
// WebSocket (recarga en caliente)
server.on("upgrade", (req, socket, head) => {
  const up = net.connect(TARGET, "127.0.0.1", () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n` + Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n") + "\r\n\r\n");
    up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on("error", () => socket.destroy());
  socket.on("error", () => up.destroy());
});
server.listen(PORT, "0.0.0.0", () => console.log(`HTTPS listo: https://localhost:${PORT} → http://localhost:${TARGET}`));
