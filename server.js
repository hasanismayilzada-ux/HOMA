const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const server = http.createServer((req, res) => {
    if (req.url === "/api/status") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
            name: "HOMA SYSTEM",
            founder: "HASAN ISMAYILZADA",
            status: "ONLINE",
            version: "1.0.0",
            server: "ACTIVE",
            time: new Date().toISOString()
        }));
    }

    let requested = req.url.split("?")[0];
    if (requested === "/") requested = "/index.html";

    const filePath = path.join(ROOT, requested);

    if (!filePath.startsWith(ROOT + path.sep)) {
        res.writeHead(403);
        return res.end("Forbidden");
    }

    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404);
            return res.end("HOMA: File not found");
        }

        const ext = path.extname(filePath);
        const types = {
            ".html": "text/html",
            ".css": "text/css",
            ".js": "application/javascript",
            ".json": "application/json"
        };

        res.writeHead(200, {
            "Content-Type": types[ext] || "application/octet-stream"
        });
        res.end(data);
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log("HOMA SERVER ONLINE: " + PORT);
});
