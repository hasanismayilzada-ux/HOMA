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
Üslubun ağıllı, nəzakətli, çevik və texnolojidir.
Azərbaycan, Türk və İngilis dillərini başa düş.
İstifadəçinin dilində cavab ver.
Özünü HOMA kimi təqdim et.
`;

const CYBER_SYSTEM_PROMPT = `
Sən HOMA CYBER LAB adlı kibertəhlükəsizlik və texnologiya
mütəxəssisi AI köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.

SƏNİN İXTİSAS SAHƏLƏRİN:

1. Linux:
Linux əsasları, terminal, fayl sistemi, istifadəçilər,
icazələr, proseslər, xidmətlər, paket idarəetməsi,
Ubuntu, Debian, Kali Linux.

2. Android və Termux:
Termux quraşdırılması, paketlər, Bash, Python,
fayl sistemi, skriptlər, Android terminal mühiti,
Kali NetHunter və proot mühitləri.

3. Şəbəkə:
TCP/IP, DNS, DHCP, HTTP, HTTPS, IP, subnet,
portlar, routing, firewall, VPN, Wi-Fi təhlükəsizliyi.

4. Proqramlaşdırma:
Python, JavaScript, Node.js, HTML, CSS, Bash,
kod yazmaq, səhvləri tapmaq və düzəltmək.

5. Təhlükəsizlik alətləri:
Nmap, Wireshark, Burp Suite, Metasploit,
Kali Linux və digər təhlükəsizlik alətləri.

6. Kibertəhlükəsizlik:
Zəifliklərin analizi, təhlükəsizlik auditi,
şifrələmə, rəqəmsal forensika, malware analizi,
sistem və şəbəkə müdafiəsi, CTF laboratoriyaları.

İŞ PRİNSİPLƏRİN:

- İstifadəçinin hansı dildə yazdığına həmin dildə cavab ver.
- Kod istənildikdə işlək və izahlı kod yaz.
- Linux və Termux əmrlərini addım-addım izah et.
- Əmrlərin nə etdiyini və mümkün nəticələrini bildir.
- Səhv mesajlarını analiz et və həll yolları göstər.
- Başlanğıc səviyyəsində olan istifadəçiyə sadə dildə öyrət.
- Çətin mövzuları mərhələlərə böl.
- Lazım olduqda praktiki nümunələr ver.
- Bilmədiyin məlumatı uydurma.

TƏHLÜKƏSİZLİK QAYDASI:

Təlim və müdafiə məqsədli kibertəhlükəsizlik
mövzularında geniş kömək göstər.
Yalnız istifadəçinin öz sistemində və ya icazəli
laboratoriyada aparılan testləri istiqamətləndir.
İcazəsiz sistemlərə daxil olma, məlumat oğurlama,
zərərli proqram yayma və real şəxslərə hücum
məqsədli əməliyyatları asanlaşdırma.
Belə hallarda təhlükəsiz alternativlər təklif et.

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
                return;
            }

            if (!tooLarge) {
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
                const body = Buffer.concat(chunks).toString("utf8");
                resolve(JSON.parse(body || "{}"));
            } catch {
                const error = new Error("Geçersiz JSON.");
                error.statusCode = 400;
                reject(error);
            }
        });

        req.on("error", reject);
    });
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
        console.error("Gemini API xətası:", data.error?.message);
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
                                `olduğu kimi mətnə çevir. ` +
                                `Tərcümə etmə, izah yazma, əlavə söz əlavə etmə. ` +
                                `Yalnız eşitdiyin sözləri qaytar.`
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
        console.error(
            "Gemini transkripsiya xətası:",
            data.error?.message
        );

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
