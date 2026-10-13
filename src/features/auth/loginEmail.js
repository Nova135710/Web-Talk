import { supabaseClient } from "../../core/supabaseClient.js";
import { HOME_PAGE_URL } from "../../core/constants.js";

export function initLoginEmail() {
    const btnLogin = document.getElementById("btn-login-email");
    if (!btnLogin) return;

    btnLogin.addEventListener("click", async (event) => {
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
}
