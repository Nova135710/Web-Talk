import "../core/analytics.js";
import { registerServiceWorker } from "../core/registerServiceWorker.js";
import { initRegisterEmail } from "../features/auth/registerEmail.js";
import { setupPasswordToggle } from "../features/auth/passwordToggle.js";

registerServiceWorker();

function initRegisterPage() {
    initRegisterEmail();
    setupPasswordToggle("password-toggle-signup", "password");
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRegisterPage, { once: true });
} else {
    initRegisterPage();
}
