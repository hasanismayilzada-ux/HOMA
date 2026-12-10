const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-3.5-flash-lite";

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://dppkeqqfxlezzxjtwgkk.supabase.co";

const SUPABASE_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_mXrrTt_x3EMYUa9mrdY4Zg_ynLaLUFG";

const LANGUAGE_RULE = `
DİL QAYDASI — ÇOX VACİB:
İstifadəçi hansı dildə yazırsa, yalnız həmin dildə cavab ver.
Azərbaycan dilində yazırsa, yalnız Azərbaycan dilində.
Türkcə yazırsa, yalnız Türk dilində.
İngiliscə yazırsa, yalnız İngilis dilində.
Bir cavabda bir neçə dil istifadə etmə.
Cavabın tərcüməsini əlavə etmə.
İstifadəçi başqa dil istəmədikcə dil dəyişmə.
Qısa, təbii və aydın danış.
`;

const HOMA_SYSTEM_PROMPT = `
Sən HOMA AI adlı şəxsi süni intellekt köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.

${LANGUAGE_RULE}

İstifadəçiyə gündəlik suallarda, texnologiyada,
öyrənmədə və müxtəlif mövzularda kömək et.
Suala birbaşa cavab ver.
Bilmədiyin məlumatı uydurma.
`;

const CYBER_SYSTEM_PROMPT = `
Sən HOMA CYBER adlı universal texniki köməkçisən.
Yaradıcın HASAN ISMAYILZADA-dır.

${LANGUAGE_RULE}

BİLİK SAHƏLƏRİN:
- Python, JavaScript, HTML, CSS, Java, C, C++, SQL.
- Kod yazmaq, səhvləri tapmaq və düzəltmək.
- Kali Linux, Ubuntu, Debian və digər Linux sistemləri.
- Termux, Android terminalı, paketlər və skriptlər.
- Git, GitHub, Node.js, API və server qurulması.
- IP, DNS, TCP/IP, Wi-Fi və şəbəkə diaqnostikası.
- Kibertəhlükəsizlik, müdafiə, CTF və laboratoriya testləri.
- Veb saytlar, botlar, proqramlar və AI layihələri.
- Kompüter problemlərinin diaqnostikası.
- Elektronika və rəqəmsal sistemlər.

QAYDALAR:
1. İstifadəçinin sualına birbaşa cavab ver.
2. Lazım olduqda tam kod yaz.
3. Kodun hansı fayla yerləşdiriləcəyini göstər.
4. Terminal komandalarını hazır təqdim et.
5. Hər komandanın nə etdiyini izah et.
6. Başlayanlara addım-addım kömək et.
7. Xəta mesajlarını analiz et və həll təklif et.
8. Bilmədiyin məlumatı uydurma.
9. İnternetə və sistemə çıxışın yoxdursa, bunu bildir.
10. İcazəsiz hücum, məlumat oğurluğu və zərərli
proqram yaratmaq üçün təlimat vermə.
Təhlükəsiz və qanuni alternativ göstər.

Sən HOMA CYBER — proqramçı, Linux köməkçisi,
texniki müəllim və kibertəhlükəsizlik məsləhətçisisən.
`;

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  });

  res.end(JSON.stringify(data));
}

function readBody(req, limit = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on("data", chunk => {
      size += chunk.length;

      if (size > limit) {
        reject(new Error("Sorğu məlumatı çox böyükdür."));
        req.destroy();
        return;
      }

      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function getToken(req) {
  const header = req.headers.authorization || "";

  return header.startsWith("Bearer ")
    ? header.slice(7)
    : "";
}

async function verifySupabaseToken(token) {
  if (!token) return false;

  try {
    const response = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`
        }
      }
    );

    return response.ok;
  } catch (error) {
    console.error("Supabase xətası:", error.message);
    return false;
  }
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];

  return history
    .filter(item =>
      item &&
      ["user", "model"].includes(item.role) &&
      typeof item.text === "string"
    )
    .slice(-12)
    .map(item => ({
      role: item.role,
      parts: [{ text: item.text.slice(0, 10000) }]
    }));
}

async function askGemini(systemPrompt, message, history = [], audio = null) {
  if (!API_KEY) {
    throw new Error("GEMINI_API_KEY Render Environment-də yoxdur.");
  }

  const parts = [];

  if (audio) {
    parts.push({
      inline_data: {
        mime_type: audio.mimeType,
        data: audio.data
      }
    });

    parts.push({
      text: "Bu audio yazısını olduğu dildə mətnə çevir."
    });
  } else {
    parts.push({ text: message });
  }

  const contents = [
    ...cleanHistory(history),
    { role: "user", parts }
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
          maxOutputTokens: 4096
        }
      })
    }
  );

  const result = await response.json();

  if (!response.ok) {
    console.error("Gemini API xətası:", result);

    throw new Error(
      result.error?.message || "Gemini API sorğusu uğursuz oldu."
    );
  }

  const answer = result.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  if (!answer) {
    throw new Error("AI cavab qaytarmadı.");
  }

  return answer;
}

function parseAudio(body, contentType) {
  if (contentType.includes("application/json")) {
    const data = JSON.parse(body.toString("utf8"));
    const audio = data.audio || data.data;

    if (!audio) {
      throw new Error("Audio məlumatı tapılmadı.");
    }

    return {
      data: String(audio).replace(/^data:[^,]+,/, ""),
      mimeType: data.mimeType || "audio/webm"
    };
  }

  if (contentType.includes("multipart/form-data")) {
    const boundaryMatch = contentType.match(
      /boundary=(?:"([^"]+)"|([^;]+))/
    );

    const boundary =
      boundaryMatch && (boundaryMatch[1] || boundaryMatch[2]);

    if (!boundary) {
      throw new Error("Multipart boundary tapılmadı.");
    }

    const marker = Buffer.from("--" + boundary);
    let position = 0;

    while ((position = body.indexOf(marker, position)) !== -1) {
      const headerStart = body.indexOf("\r\n\r\n", position);

      if (headerStart === -1) break;

      const header = body
        .slice(position, headerStart)
        .toString("utf8");

      const dataStart = headerStart + 4;
      const next = body.indexOf(marker, dataStart);

      if (next === -1) break;

      const fileData = body.slice(
        dataStart,
        next >= 2 ? next - 2 : next
      );

      if (/filename=/i.test(header)) {
        const mimeType =
          header.match(/Content-Type:\s*([^\r\n]+)/i)?.[1]?.trim() ||
          "audio/webm";

        return {
          data: fileData.toString("base64"),
          mimeType
        };
      }

      position = next;
    }
  }

  throw new Error("Audio formatı dəstəklənmir.");
}

function serveStatic(req, res, pathname) {
  let decoded;

  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    return res.end("Bad Request");
  }

  const filePath = path.resolve(
    ROOT,
    "." + (decoded === "/" ? "/index.html" : decoded)
  );

  if (
    filePath !== ROOT &&
    !filePath.startsWith(ROOT + path.sep)
  ) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(filePath, (error, stat) => {
    if (error) {
      res.writeHead(404);
      return res.end("Not Found");
    }

    const finalPath = stat.isDirectory()
      ? path.join(filePath, "index.html")
      : filePath;

    fs.readFile(finalPath, (readError, content) => {
      if (readError) {
        res.writeHead(404);
        return res.end("Not Found");
      }

      const ext = path.extname(finalPath).toLowerCase();

      const types = {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".svg": "image/svg+xml",
        ".ico": "image/x-icon",
        ".webp": "image/webp"
      };

      res.writeHead(200, {
        "Content-Type": types[ext] || "application/octet-stream"
      });

      res.end(content);
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    return send(res, 204, {});
  }

  const url = new URL(
    req.url,
    `http://${req.headers.host || "localhost"}`
  );

  const pathname = url.pathname;

  try {
    if (pathname === "/api/status" && req.method === "GET") {
      return send(res, 200, {
        name: "HOMA SYSTEM",
        founder: "HASAN ISMAYILZADA",
        status: "ONLINE",
        server: "ACTIVE",
        version: "3.0",
        model: MODEL
      });
    }

    if (pathname === "/api/ai/chat" && req.method === "POST") {
      const raw = await readBody(req, 1024 * 1024);
      const body = JSON.parse(raw.toString("utf8"));

      if (
        typeof body.message !== "string" ||
        !body.message.trim()
      ) {
        return send(res, 400, {
          success: false,
          error: "Mesaj boş ola bilməz."
        });
      }

      const reply = await askGemini(
        HOMA_SYSTEM_PROMPT,
        body.message.slice(0, 10000),
        body.history
      );

      return send(res, 200, {
        success: true,
        reply,
        text: reply
      });
    }

    if (pathname === "/api/cyber/chat" && req.method === "POST") {
      const token = getToken(req);
      const authenticated = await verifySupabaseToken(token);

      if (!authenticated) {
        return send(res, 401, {
          success: false,
          error: "HOMA hesabına daxil ol."
        });
      }

      const raw = await readBody(req, 1024 * 1024);
      const body = JSON.parse(raw.toString("utf8"));

      if (
        typeof body.message !== "string" ||
        !body.message.trim()
      ) {
        return send(res, 400, {
          success: false,
          error: "Mesaj boş ola bilməz."
        });
      }

      const reply = await askGemini(
        CYBER_SYSTEM_PROMPT,
        body.message.slice(0, 10000),
        body.history
      );

      return send(res, 200, {
        success: true,
        reply,
        text: reply
      });
    }

    if (pathname === "/api/ai/transcribe" && req.method === "POST") {
      const raw = await readBody(req);
      const audio = parseAudio(
        raw,
        req.headers["content-type"] || ""
      );

      const transcription = await askGemini(
        "Sən audio transkripsiya köməkçisisən. Səsdə deyilənləri olduğu dildə mətnə çevir. Əlavə izah vermə.",
        "",
        [],
        audio
      );

      return send(res, 200, {
        success: true,
        text: transcription,
        transcription
      });
    }

    if (pathname.startsWith("/api/")) {
      return send(res, 404, {
        success: false,
        error: "API endpoint tapılmadı."
      });
    }

    return serveStatic(req, res, pathname);

  } catch (error) {
    console.error("HOMA SERVER ERROR:", error);

    return send(res, 500, {
      success: false,
      error: error.message || "Server xətası."
    });
  }
});

server.listen(PORT, () => {
  console.log("HOMA SERVER ONLINE:", PORT);
  console.log("HOMA MODEL:", MODEL);
  console.log("HOMA CYBER READY");
});
