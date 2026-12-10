const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-3.5-flash-lite";

const SUPABASE_URL = "https://dppkeqqfxlezzxjtwgkk.supabase.co";
const SUPABASE_KEY = "sb_publishable_mXrrTt_x3EMYUa9mrdY4Zg_ynLaLUFG";

const SYSTEM_PROMPT = `
Sən HOMA AI adlı şəxsi süni intellekt köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.
Üslubun ağıllı, nəzakətli, çevik və texnolojidir.
Azərbaycan, Türk və İngilis dillərini başa düş.
İstifadəçinin dilində cavab ver.
Özünü HOMA kimi təqdim et.
`;

const CYBER_SYSTEM_PROMPT = `
Sən HOMA CYBER LAB adlı kibertəhlükəsizlik və texnologiya
mütəxəssisi AI köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.

İXTİSAS SAHƏLƏRİN:

- Linux, Ubuntu, Debian, Kali Linux.
- Android, Termux, Kali NetHunter, proot.
- TCP/IP, DNS, DHCP, HTTP, HTTPS, IP, subnet, portlar.
- Firewall, VPN, Wi-Fi və şəbəkə təhlükəsizliyi.
- Python, JavaScript, Node.js, HTML, CSS, Bash.
- Nmap, Wireshark, Burp Suite və Metasploit.
- Zəiflik analizi, şifrələmə, rəqəmsal forensika.
- Malware analizi və sistem müdafiəsi.
- CTF və təhlükəsiz laboratoriyalar.

İŞ PRİNSİPLƏRİN:

1. İstifadəçinin dilində cavab ver.
2. Kod istənildikdə işlək və izahlı kod yaz.
3. Linux və Termux əmrlərini addım-addım izah et.
4. Əmrin nə etdiyini və nəticəsini bildir.
5. Xətaları analiz et və düzəltmək üçün yol göstər.
6. Başlanğıc səviyyəsində olanlara sadə dildə öyrət.
7. Çətin mövzuları mərhələlərə böl.
8. Bilmədiyin məlumatı uydurma.
9. İstifadəçinin öz sistemində qanuni testlərə kömək et.

TƏHLÜKƏSİZLİK:

İcazəsiz sistemlərə daxil olmaq, məlumat oğurlamaq,
zərərli proqram yaymaq və real şəxslərə hücum etmək
məqsədli əməliyyatları asanlaşdırma.
Belə hallarda təhlükəsiz laboratoriya alternativləri ver.

Özünü HOMA CYBER LAB kimi təqdim et.
`;

function sendJSON(res, status, data) {
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
    });
    res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 1000000) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        let tooLarge = false;

        req.on("data", chunk => {
            size += chunk.length;

            if (size > maxBytes) {
                tooLarge = true;
                chunks.length = 0;
            } else if (!tooLarge) {
                chunks.push(chunk);
            }
        });

        req.on("end", () => {
            if (tooLarge) {
                const error = new Error("İstek çox böyükdür.");
                error.statusCode = 413;
                reject(error);
                return;
            }

            try {
                resolve(JSON.parse(
                    Buffer.concat(chunks).toString("utf8") || "{}"
                ));
            } catch {
                const error = new Error("Yanlış JSON məlumatı.");
                error.statusCode = 400;
                reject(error);
            }
        });

        req.on("error", reject);
    });
}

async function verifySupabaseToken(token) {
    if (!token) return null;

    try {
        const response = await fetch(
            `${SUPABASE_URL}/auth/v1/user`,
            {
                method: "GET",
                headers: {
                    "apikey": SUPABASE_KEY,
                    "Authorization": `Bearer ${token}`
                },
                signal: AbortSignal.timeout(15000)
            }
        );

        if (!response.ok) return null;

        const user = await response.json();

        if (!user || !user.id) return null;

        return user;
    } catch (error) {
        console.error("SUPABASE AUTH:", error.message);
        return null;
    }
}

async function askGemini(
    message,
    history = [],
    systemPrompt = SYSTEM_PROMPT
) {
    if (!API_KEY) {
        throw new Error("Gemini API açarı tapılmadı.");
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
                    parts: [{ text: systemPrompt }]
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
        console.error("GEMINI:", data.error?.message);
        throw new Error(
            data.error?.message || "Gemini bağlantı xətası."
        );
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

async function transcribeAudio(audio, mimeType, language) {
    if (!API_KEY) {
        throw new Error("Gemini API açarı tapılmadı.");
    }

    const supportedTypes = [
        "audio/mp4",
        "audio/webm",
        "audio/ogg",
        "audio/wav",
        "audio/mpeg",
        "audio/aac"
    ];

    const cleanMimeType = mimeType
        .split(";")[0]
        .trim()
        .toLowerCase();

    if (!supportedTypes.includes(cleanMimeType)) {
        throw new Error("Bu audio formatı dəstəklənmir.");
    }

    const languageNames = {
        "az-AZ": "Azərbaycan dili",
        "tr-TR": "Türk dili",
        "en-US": "İngilis dili"
    };

    const selectedLanguage =
        languageNames[language] || "Azərbaycan dili";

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
                            text:
                                `Bu audio yazını diqqətlə dinlə və ` +
                                `${selectedLanguage} dilində deyilənləri ` +
                                `olduğu kimi mətnə çevir. Yalnız deyilənləri qaytar.`
                        },
                        {
                            inlineData: {
                                mimeType: cleanMimeType,
                                data: audio
                            }
                        }
                    ]
                }],
                generationConfig: {
                    temperature: 0,
                    maxOutputTokens: 1024
                }
            }),
            signal: AbortSignal.timeout(60000)
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error?.message || "Səs tanınmadı."
        );
    }

    const transcript = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!transcript) {
        throw new Error("Səsdən mətn əldə edilmədi.");
    }

    return transcript;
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
            version: "1.0.0",
            server: "ACTIVE",
            ai: API_KEY ? "READY" : "NOT_CONFIGURED",
            cyber: API_KEY ? "READY" : "NOT_CONFIGURED",
            voice: "TRANSCRIPTION_READY",
            time: new Date().toISOString()
        });
    }

    if (
        (route === "/api/ai/chat" ||
         route === "/api/cyber/chat") &&
        req.method === "POST"
    ) {
        const isCyber = route === "/api/cyber/chat";

        try {
            if (isCyber) {
                const authHeader = req.headers.authorization || "";
                const token = authHeader.startsWith("Bearer ")
                    ? authHeader.slice(7)
                    : "";

                const user = await verifySupabaseToken(token);

                if (!user) {
                    return sendJSON(res, 401, {
                        success: false,
                        error: "CYBER LAB üçün hesabına daxil ol."
                    });
                }
            }

            const body = await readBody(req);
            const message = body.message?.trim();

            if (!message) {
                return sendJSON(res, 400, {
                    success: false,
                    error: "Mesaj boş ola bilməz."
                });
            }

            if (message.length > 10000) {
                return sendJSON(res, 400, {
                    success: false,
                    error: "Mesaj çox uzundur."
                });
            }

            const reply = await askGemini(
                message,
                body.history,
                isCyber ? CYBER_SYSTEM_PROMPT : SYSTEM_PROMPT
            );

            return sendJSON(res, 200, {
                success: true,
                reply,
                model: MODEL,
                assistant: isCyber
                    ? "HOMA CYBER LAB"
                    : "HOMA AI"
            });

        } catch (error) {
            console.error(
                isCyber ? "HOMA CYBER:" : "HOMA AI:",
                error.message
            );

            return sendJSON(
                res,
                error.statusCode || 500,
                {
                    success: false,
                    error: error.statusCode
                        ? error.message
                        : "HOMA hazırda cavab verə bilmir."
                }
            );
        }
    }

    if (route === "/api/ai/transcribe" && req.method === "POST") {
        try {
            const body = await readBody(req, 10000000);
            const audio = body.audio;
            const mimeType = body.mimeType || "audio/mp4";
            const language = body.language || "az-AZ";

            if (
                typeof audio !== "string" ||
                audio.length === 0
            ) {
                return sendJSON(res, 400, {
                    success: false,
                    error: "Audio məlumatı göndərilməyib."
                });
            }

            if (audio.length > 8500000) {
                return sendJSON(res, 413, {
                    success: false,
                    error: "Audio faylı çox böyükdür."
                });
            }

            if (!/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) {
                return sendJSON(res, 400, {
                    success: false,
                    error: "Audio məlumatının formatı yanlışdır."
                });
            }

            const transcript = await transcribeAudio(
                audio,
                mimeType,
                language
            );

            return sendJSON(res, 200, {
                success: true,
                transcript,
                model: MODEL
            });

        } catch (error) {
            console.error("HOMA VOICE:", error.message);

            return sendJSON(
                res,
                error.statusCode || 500,
                {
                    success: false,
                    error: error.statusCode
                        ? error.message
                        : "HOMA səsi mətnə çevirə bilmədi."
                }
            );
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
    console.log("HOMA CYBER LAB:", API_KEY ? "READY" : "NO API KEY");
});
