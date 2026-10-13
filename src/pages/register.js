import { supabaseClient } from "../config/supabaseClient.js";
import { HOME_PAGE_URL } from "../core/constants.js";
import { registerServiceWorker } from "../core/registerServiceWorker.js";

registerServiceWorker();

function initRegisterPage() {
    document.getElementById("btn-register")?.addEventListener("click", async (event) => {
        event.preventDefault();
        const email = document.getElementById("email")?.value.trim();
        const password = document.getElementById("password")?.value;

        if (!email || !password) {
            alert("Please enter email and password.");
            return;
        }

        const { data, error } = await supabaseClient.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: `${window.location.origin}/index.html` },
        });

        if (error) {
            alert(error.message);
            return;
        }
        if (!data.session) {
            alert("Account created. Please check your email and confirm before logging in.");
            window.location.replace("/index.html");
            return;
        }
        alert("Signup successful.");
        window.location.replace(HOME_PAGE_URL);
    });

    document.getElementById("password-toggle-signup")?.addEventListener("change", (event) => {
        const password = document.getElementById("password");
        if (password) {
            password.type = event.target.checked ? "text" : "password";
        }
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRegisterPage, { once: true });
} else {
    initRegisterPage();
}
