
const HOMA = {
    name: "HOMA SYSTEM",
    version: "1.0.0",
    status: "ONLINE",

    start() {
        console.log("HOMA SYSTEM başladıldı.");

        this.showStatus();
        this.setTime();

        setInterval(() => this.setTime(), 1000);
    },

    showStatus() {
        const status = document.getElementById("system-status");

        if (status) {
            status.textContent = this.status;
        }
    },

    setTime() {
        const clock = document.getElementById("system-time");

        if (clock) {
            clock.textContent = new Date().toLocaleTimeString();
        }
    },

    notify(message) {
        alert("HOMA SYSTEM: " + message);
    }
};

document.addEventListener("DOMContentLoaded", () => {
    HOMA.start();
});

window.HOMA = HOMA;
