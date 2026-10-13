import "../core/analytics.js";
import { supabaseClient } from "../core/supabaseClient.js";
import { HOME_PAGE_URL } from "../core/constants.js";
import { registerServiceWorker } from "../core/registerServiceWorker.js";
import { initLoginEmail } from "../features/auth/loginEmail.js";
import { initLoginGoogle } from "../features/auth/loginGoogle.js";
import { setupPasswordToggle } from "../features/auth/passwordToggle.js";

registerServiceWorker();

async function redirectIfAlreadyLoggedIn() {
    const { data } = await supabaseClient.auth.getSession();
    if (data?.session) {
        window.location.replace(HOME_PAGE_URL);
    }
}

function initLoginPage() {
    redirectIfAlreadyLoggedIn();
    initLoginEmail();
    initLoginGoogle();
    setupPasswordToggle("password-toggle-login", "password");
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLoginPage, { once: true });
} else {
    initLoginPage();
}
