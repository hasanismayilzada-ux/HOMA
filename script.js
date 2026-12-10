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
        if (status) {
            status.textContent = data ? data.status : "OFFLINE";
        }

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
    }
};

document.addEventListener("DOMContentLoaded", () => HOMA.start());
window.HOMA = HOMA;
