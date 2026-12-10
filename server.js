const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://dppkeqqfxlezzxjtwgkk.supabase.co";

const SUPABASE_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_mXrrTt_x3EMYUa9mrdY4Zg_ynLaLUFG";

const CYBER_SYSTEM_PROMPT = `
Sən HOMA CYBER adlı universal texniki süni intellekt köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.

SƏNİN İŞİN:
İstifadəçilərə texnologiya və kompüter sahəsində geniş kömək göstərməkdir.

BİLİK SAHƏLƏRİN:
- Python, JavaScript, HTML, CSS, Java, C, C++, SQL.
- Kod yazmaq, səhvləri tapmaq və düzəltmək.
- Kali Linux, Ubuntu, Debian və digər Linux sistemləri.
- Termux, Android terminalı, paketlər və skriptlər.
- Git, GitHub, Node.js, API və serverlər.
- IP, DNS, TCP/IP, Wi-Fi və şəbəkə diaqnostikası.
- Kibertəhlükəsizlik, müdafiə, CTF və laboratoriya testləri.
- Veb saytlar, botlar, proqramlar və AI layihələri.
- Kompüter problemləri və texniki dəstək.
- Elektronika və rəqəmsal sistemlər.

QAYDALAR:
1. Suala birbaşa cavab ver.
2. Lazım olduqda tam kod yaz.
3. Kodun hansı fayla yerləşdiriləcəyini bildir.
4. Terminal komandalarını hazır təqdim et.
5. Komandaların nə etdiyini izah et.
6. Başlayanlara addım-addım öyrət.
7. Xəta mesajlarını analiz et.
8. Azərbaycan, Türk və İngilis dillərində cavab ver.
9. Bilmədiyin məlumatı uydurma.
10. İnternetə və sistemə çıxışın yoxdursa, bunu bildir.
11. İcazəsiz hücum, məlumat oğurluğu və zərərli proqram
üçün təlimat vermə. Təhlükəsiz alternativ göstər.

Sən HOMA CYBER — proqramçı, Linux köməkçisi,
texniki müəllim və kibertəhlükəsizlik məsləhətçisisən.
`;

const HOMA_SYSTEM_PROMPT = `
Sən HOMA AI adlı şəxsi süni intellekt köməkçisisən.
Yaradıcın HASAN ISMAYILZADA-dır.
İstifadəçiyə Azərbaycan, Türk və İngilis dillərində
kömək et. Aydın, dəqiq və faydalı cavablar ver.
Kod, texnologiya, gündəlik suallar və öyrənmə
mövzularında kömək et. Bilmədiyini uydurma.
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
        reject(new Error("Request body çox böyükdür."));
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
    console.error("Supabase yoxlama xətası:", error.message);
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
      headers: { "Content-Type": "application/json" },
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
    console.error("Gemini xətası:", result);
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

    if (!audio) throw new Error("Audio məlumatı tapılmadı.");

    return {
      data: String(audio).replace(/^data:[^,]+,/, ""),
      mimeType: data.mimeType || "audio/webm"
    };
  }

  if (contentType.includes("multipart/form-data")) {
    const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.slice(1).find(Boolean);
    if (!boundary) throw new Error("Multipart boundary tapılmadı.");

    const marker = Buffer.from("--" + boundary);
    let position = 0;

    while ((position = body.indexOf(marker, position)) !== -1) {
      const headerStart = body.indexOf("\r\n\r\n", position);
      if (headerStart === -1) break;

      const header = body.slice(position, headerStart).toString("utf8");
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
  let filePath = path.join(
    ROOT,
    pathname === "/" ? "index.html" : decodeURIComponent(pathname)
  );

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(filePath, (error, stat) => {
    if (!error && stat.isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    fs.readFile(filePath, (readError, content) => {
      if (readError) {
        res.writeHead(404);
        return res.end("Not Found");
      }

      const ext = path.extname(filePath).toLowerCase();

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

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (pathname === "/api/status" && req.method === "GET") {
      return send(res, 200, {
        name: "HOMA SYSTEM",
        founder: "HASAN ISMAYILZADA",
        status: "ONLINE",
        server: "ACTIVE",
        version: "3.0"
      });
    }

    if (
      pathname === "/api/ai/chat" &&
      req.method === "POST"
    ) {
      const body = JSON.parse((await readBody(req, 1024 * 1024)).toString("utf8"));

      if (typeof body.message !== "string" || !body.message.trim()) {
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

    if (
      pathname === "/api/cyber/chat" &&
      req.method === "POST"
    ) {
      const token = getToken(req);
      const authenticated = await verifySupabaseToken(token);

      if (!authenticated) {
        return send(res, 401, {
          success: false,
          error: "HOMA hesabına daxil ol."
        });
      }

      const body = JSON.parse((await readBody(req, 1024 * 1024)).toString("utf8"));

      if (typeof body.message !== "string" || !body.message.trim()) {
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

    if (
      pathname === "/api/ai/transcribe" &&
      req.method === "POST"
    ) {
      const raw = await readBody(req);
      const audio = parseAudio(raw, req.headers["content-type"] || "");

      const transcription = await askGemini(
        "Sən audio transkripsiya köməkçisisən. Səsdə deyilənləri dəyişdirmədən, olduğu dildə yazıya çevir. Əlavə izah vermə.",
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
  console.log("HOMA CYBER READY");
});
