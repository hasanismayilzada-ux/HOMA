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
        if (!user || !window.homaSupabase) return;

        const { data, error } = await window.homaSupabase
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
        const avatar = document.getElementById("profile-avatar");

        if (username) username.value = data?.username || "";
        if (fullname) fullname.value = data?.full_name || user.user_metadata?.full_name || "";
        if (avatar) avatar.value = data?.avatar_url || "";
    },

    async saveProfile() {
        const user = window.homaCurrentUser;
        if (!user || !window.homaSupabase) return;

        const username = document.getElementById("profile-username")?.value.trim();
        const fullname = document.getElementById("profile-fullname")?.value.trim();
        const avatar = document.getElementById("profile-avatar")?.value.trim();

        const message = document.getElementById("profile-message");

        if (!username || !fullname) {
            if (message) message.textContent = "Kullanıcı adı ve ad soyad zorunludur.";
            return;
        }

        if (message) message.textContent = "Profil kaydediliyor...";

        const { error } = await window.homaSupabase
            .from("profiles")
            .upsert({
                id: user.id,
                username,
                full_name: fullname,
                avatar_url: avatar || null,
                updated_at: new Date().toISOString()
            });

        if (error) {
            if (message) message.textContent = "Hata: " + error.message;
            return;
        }

        if (message) message.textContent = "Profil başarıyla kaydedildi!";
    }
};

document.addEventListener("DOMContentLoaded", () => HOMA.start());
window.HOMA = HOMA;
