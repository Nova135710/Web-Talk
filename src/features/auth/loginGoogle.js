import { supabaseClient } from "../../core/supabaseClient.js";

export function initLoginGoogle() {
    const btnGoogle = document.getElementById("btn-login-google");
    if (!btnGoogle) return;

    btnGoogle.addEventListener("click", async (event) => {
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
}
