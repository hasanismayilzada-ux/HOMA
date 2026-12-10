const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-3.5-flash-lite";

const SYSTEM_PROMPT = `
Sən HOMA AI adlı şəxsi süni intellekt köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.
Üslubun JARVIS kimidir: ağıllı, nəzakətli,
çevik, texnoloji və səmimi.
Azərbaycan, Türk və İngilis dillərini başa düş.
İstifadəçinin hansı dildə yazdığına həmin dildə cavab ver.
Cavablarını aydın, faydalı və konkret yaz.
Özünü HOMA kimi təqdim et.
`;

function sendJSON(res, status, data) {
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
    });
    res.end(JSON.stringify(data));
}

function readBody(req, limit = 12000000) {
    return new Promise((resolve, reject) => {
        let body = "";
        let size = 0;

        req.on("data", chunk => {
            size += chunk.length;

            if (size > limit) {
                reject(new Error("İstek çok büyük."));
                req.destroy();
                return;
            }

            body += chunk.toString("utf8");
        });

        req.on("end", () => {
            try {
                resolve(JSON.parse(body || "{}"));
            } catch {
                reject(new Error("Geçersiz JSON."));
            }
        });

        req.on("error", reject);
    });
}

async function askGemini(message, history = []) {
    if (!API_KEY) {
        throw new Error("Gemini API anahtarı bulunamadı.");
    }

    const safeHistory = Array.isArray(history)
        ? history.slice(-12).filter(item =>
            item &&
            ["user", "model"].includes(item.role) &&
            typeof item.text === "string"
        )
        : [];

    const contents = [
        ...safeHistory.map(item => ({
            role: item.role,
            parts: [{ text: item.text.slice(0, 5000) }]
        })),
        {
            role: "user",
            parts: [{ text: message }]
        }
    ];

    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: SYSTEM_PROMPT }]
                },
                contents,
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 2048
                }
            }),
            signal: AbortSignal.timeout(60000)
        }
    );

    const data = await response.json();

    if (!response.ok) {
        console.error("Gemini API xətası:", data.error?.message);
        throw new Error(data.error?.message || "Gemini bağlantı xətası.");
    }

    const reply = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!reply) {
        throw new Error("HOMA cavab yarada bilmədi.");
    }

    return reply;
}

// HOMA SƏS TANIMA SİSTEMİ
async function transcribeAudio(audio, mimeType) {
    if (!API_KEY) {
        throw new Error("Gemini API açarı tapılmadı.");
    }

    const allowedTypes = [
        "audio/webm",
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/m4a",
        "audio/x-m4a",
        "audio/mpeg",
        "audio/mp3",
        "audio/aac",
        "audio/ogg",
        "audio/wav",
        "audio/3gpp"
    ];

    const normalizedType = String(mimeType || "")
        .toLowerCase()
        .split(";")[0]
        .trim();

    if (!allowedTypes.some(type =>
        type.split(";")[0] === normalizedType
    )) {
        throw new Error("Bu audio formatı dəstəklənmir: " + normalizedType);
    }

    if (
        typeof audio !== "string" ||
        !audio.length ||
        audio.length > 8000000 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(audio)
    ) {
        throw new Error("Audio məlumatı yanlışdır və ya çox böyükdür.");
    }

    const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                contents: [{
                    role: "user",
                    parts: [
                        {
                            text: `
Bu audio yazısında deyilənləri olduğu kimi mətnə çevir.
Azərbaycan, Türk və ya İngilis dilini avtomatik müəyyən et.
Danışanın dilini dəyişmə və tərcümə etmə.
Yalnız eşitdiyin danışığın mətnini qaytar.
Əgər danışıq eşidilmirsə, boş mətn qaytar.
`
                        },
                        {
                            inlineData: {
                                mimeType: normalizedType,
                                data: audio
                            }
                        }
                    ]
                }],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 1024
                }
            }),
            signal: AbortSignal.timeout(60000)
        }
    );

    const data = await response.json();

    if (!response.ok) {
        console.error("Gemini audio xətası:", data.error?.message);
        throw new Error(data.error?.message || "Audio tanınmadı.");
    }

    const transcript = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    return transcript || "";
}

const server = http.createServer(async (req, res) => {
    const url = new URL(
        req.url,
        `http://${req.headers.host || "localhost"}`
    );

    const route = url.pathname;

    if (route === "/api/status" && req.method === "GET") {
        return sendJSON(res, 200, {
            name: "HOMA SYSTEM",
            founder: "HASAN ISMAYILZADA",
            status: "ONLINE",
            version: "1.1.0",
            server: "ACTIVE",
            ai: API_KEY ? "READY" : "NOT_CONFIGURED",
            voice: API_KEY ? "READY" : "NOT_CONFIGURED",
            time: new Date().toISOString()
        });
    }

    // MƏTN CHAT
    if (route === "/api/ai/chat" && req.method === "POST") {
        try {
            const body = await readBody(req);
            const message = body.message?.trim();

            if (!message) {
                return sendJSON(res, 400, {
                    error: "Mesaj boş ola bilməz."
                });
            }

            if (message.length > 10000) {
                return sendJSON(res, 400, {
                    error: "Mesaj çox uzundur."
                });
            }

            const reply = await askGemini(message, body.history);

            return sendJSON(res, 200, {
                success: true,
                reply,
                model: MODEL
            });

        } catch (error) {
            console.error("HOMA AI:", error.message);

            return sendJSON(res, 500, {
                success: false,
                error: "HOMA AI hazırda cavab verə bilmir."
            });
        }
    }

    // SƏSİ MƏTNƏ ÇEVİRMƏ
    if (route === "/api/ai/transcribe" && req.method === "POST") {
        try {
            const body = await readBody(req);

            const transcript = await transcribeAudio(
                body.audio,
                body.mimeType
            );

            return sendJSON(res, 200, {
                success: true,
                transcript,
                language: "auto",
                model: MODEL
            });

        } catch (error) {
            console.error("HOMA VOICE:", error.message);

            return sendJSON(res, 500, {
                success: false,
                error: error.message || "Səs tanınmadı."
            });
        }
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
        return sendJSON(res, 405, {
            error: "Method not allowed."
        });
    }

    let requested;

    try {
        requested = decodeURIComponent(route);
    } catch {
        return sendJSON(res, 400, {
            error: "Invalid path."
        });
    }

    if (requested === "/") {
        requested = "/index.html";
    }

    const filePath = path.resolve(ROOT, "." + requested);

    if (
        filePath !== ROOT &&
        !filePath.startsWith(ROOT + path.sep)
    ) {
        return sendJSON(res, 403, {
            error: "Forbidden"
        });
    }

    fs.readFile(filePath, (err, data) => {
        if (err) {
            return sendJSON(res, 404, {
                error: "HOMA: File not found"
            });
        }

        const ext = path.extname(filePath);

        const types = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".json": "application/json; charset=utf-8"
        };

        res.writeHead(200, {
            "Content-Type":
                types[ext] || "application/octet-stream"
        });

        res.end(req.method === "HEAD" ? undefined : data);
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log("HOMA SERVER ONLINE: " + PORT);
    console.log("HOMA AI:", API_KEY ? "READY" : "NO API KEY");
    console.log("HOMA VOICE:", API_KEY ? "READY" : "NO API KEY");
});
