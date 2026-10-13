import { supabaseClient } from "../config/supabaseClient.js";
import { HOME_PAGE_URL } from "../core/constants.js";
import { registerServiceWorker } from "../core/registerServiceWorker.js";

registerServiceWorker();

async function redirectIfAlreadyLoggedIn() {
    const { data } = await supabaseClient.auth.getSession();
    if (data.session) {
        window.location.replace(HOME_PAGE_URL);
    }
}

function initLoginPage() {
    redirectIfAlreadyLoggedIn();

    document.getElementById("btn-login-email")?.addEventListener("click", async (event) => {
        event.preventDefault();
        const email = document.getElementById("email")?.value.trim();
        const password = document.getElementById("password")?.value;

        if (!email || !password) {
            alert("Please enter email and password.");
            return;
        }

        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) {
            alert(error.message);
            return;
        }
        if (data.session) {
            window.location.replace(HOME_PAGE_URL);
        }
    });

    document.getElementById("btn-login-google")?.addEventListener("click", async (event) => {
        event.preventDefault();
        const { error } = await supabaseClient.auth.signInWithOAuth({
            provider: "google",
            options: {
                redirectTo: `${window.location.origin}/index.html`,
                queryParams: { prompt: "select_account" },
            },
        });
        if (error) {
            alert(error.message);
        }
    });

    document.getElementById("password-toggle-login")?.addEventListener("change", (event) => {
        const password = document.getElementById("password");
        if (password) {
            password.type = event.target.checked ? "text" : "password";
        }
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLoginPage, { once: true });
} else {
    initLoginPage();
}
