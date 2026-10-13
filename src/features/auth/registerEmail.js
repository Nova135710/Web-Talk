import { supabaseClient } from "../../core/supabaseClient.js";
import { HOME_PAGE_URL } from "../../core/constants.js";

export function initRegisterEmail() {
    const btnRegister = document.getElementById("btn-register");
    if (!btnRegister) return;

    btnRegister.addEventListener("click", async (event) => {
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
}
