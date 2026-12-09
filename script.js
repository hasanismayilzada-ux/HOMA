const HOMA = {
    name: "HOMA SYSTEM",
    version: "1.0.0",
    status: "ONLINE",

    start() {
        console.log("HOMA SYSTEM başlatıldı.");

        this.showStatus();
        this.updateClock();

        setInterval(() => this.updateClock(), 1000);
    },

    showStatus() {
        const status = document.getElementById("system-status");

        if (status) {
            status.textContent = this.status;
        }
    },

    updateClock() {
        const now = new Date();

        const clock = document.getElementById("system-time");
        const date = document.getElementById("system-date");

        if (clock) {
            clock.textContent = now.toLocaleTimeString("tr-TR");
        }

        if (date) {
            date.textContent = now.toLocaleDateString("tr-TR", {
                day: "2-digit",
                month: "long",
                year: "numeric"
            });
        }
    },

    notify(message) {
        alert(this.name + ": " + message);
    }
};

document.addEventListener("DOMContentLoaded", () => {
    HOMA.start();
});

window.HOMA = HOMA;
