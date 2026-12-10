const HOMA = {
    name: "HOMA SYSTEM",
    version: "1.0.0",
    status: "CONNECTING",

    async start() {
        console.log("HOMA SYSTEM başladılır...");
        this.updateClock();
        setInterval(() => this.updateClock(), 1000);
        await this.checkServer();
        setInterval(() => this.checkServer(), 10000);
    },

    async checkServer() {
        try {
            const response = await fetch("/api/status", {
                cache: "no-store"
            });

            if (!response.ok) throw new Error("Server cavab vermədi");

            const data = await response.json();
            this.status = data.status;
            this.showStatus(data);
            console.log("HOMA SERVER:", data);
        } catch (error) {
            this.status = "OFFLINE";
            this.showStatus(null);
            console.error("HOMA bağlantı xətası:", error);
        }
    },

    showStatus(data) {
        const status = document.getElementById("system-status");
        if (status) status.textContent = data ? data.status : "OFFLINE";

        const top = document.querySelector(".topbar .online");
        if (top) {
            top.textContent = data ? "● ONLINE" : "● OFFLINE";
            top.style.color = data ? "#00ff91" : "#ff365e";
        }

        const version = document.getElementById("homa-version");
        if (version && data) version.textContent = data.version;
    },

    updateClock() {
        const now = new Date();
        const clock = document.getElementById("clock");
        const date = document.getElementById("date");
        const topdate = document.getElementById("topdate");

        if (clock) clock.textContent = now.toLocaleTimeString("tr-TR");

        if (date) {
            date.textContent = now.toLocaleDateString("tr-TR", {
                day: "2-digit",
                month: "long",
                year: "numeric",
                weekday: "long"
            });
        }

        if (topdate) topdate.textContent = now.toLocaleDateString("tr-TR");
    },

    async loadProfile(user) {
        const client = window.homaSupabase;
        if (!user || !client) return;

        const { data, error } = await client
            .from("profiles")
            .select("username, full_name, avatar_url")
            .eq("id", user.id)
            .maybeSingle();

        if (error) {
            console.error("Profil xətası:", error.message);
            return;
        }

        const username = document.getElementById("profile-username");
        const fullname = document.getElementById("profile-fullname");
        const preview = document.getElementById("profile-avatar-preview");

        if (username) username.value = data?.username || "";

        if (fullname) {
            fullname.value =
                data?.full_name ||
                user.user_metadata?.full_name ||
                "";
        }

        if (preview && data?.avatar_url) {
            preview.src = data.avatar_url;
            preview.style.display = "block";
        } else if (preview) {
            preview.removeAttribute("src");
            preview.style.display = "none";
        }
    },

    async saveProfile() {
        const user = window.homaCurrentUser;
        const client = window.homaSupabase;

        if (!user || !client) {
            this.profileMessage("Əvvəlcə hesabına giriş et.", true);
            return;
        }

        const usernameInput = document.getElementById("profile-username");
        const fullnameInput = document.getElementById("profile-fullname");

        const username = usernameInput?.value.trim().toLowerCase();
        const fullname = fullnameInput?.value.trim();

        if (!username || !fullname) {
            this.profileMessage("Kullanıcı adı ve ad soyad zorunludur.", true);
            return;
        }

        if (!/^[a-z0-9_]{3,20}$/.test(username)) {
            this.profileMessage(
                "Kullanıcı adı 3-20 karakter olmalı. Yalnızca İngilizce harf, rakam ve _ kullan.",
                true
            );
            return;
        }

        this.profileMessage("Profil kaydediliyor...");

        try {
            const { error } = await client
                .from("profiles")
                .upsert({
                    id: user.id,
                    username,
                    full_name: fullname,
                    updated_at: new Date().toISOString()
                });

            if (error) {
                if (error.code === "23505") {
                    this.profileMessage(
                        "Bu kullanıcı adı zaten kullanılıyor. Başka bir ad seç.",
                        true
                    );
                    return;
                }

                throw error;
            }

            const { error: metadataError } = await client.auth.updateUser({
                data: { full_name: fullname }
            });

            if (metadataError) {
                console.warn("Hesap adı güncellenemedi:", metadataError.message);
            }

            const nameDisplay = document.getElementById("user-name");
            if (nameDisplay) nameDisplay.textContent = fullname;

            this.profileMessage("Profil başarıyla kaydedildi!");

        } catch (error) {
            this.profileMessage("Hata: " + error.message, true);
        }
    },

    profileMessage(message, isError = false) {
        const box = document.getElementById("profile-message");
        if (!box) return;

        box.textContent = message;
        box.style.color = isError ? "#ff365e" : "#00ff91";
    }
};

document.addEventListener("DOMContentLoaded", () => HOMA.start());

window.HOMA = HOMA;
