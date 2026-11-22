import { supabaseClient } from "../config/supabaseClient.js";

const btnSendLink = document.getElementById("btn-send-link");

btnSendLink.addEventListener("click", async (event)=> {
    event.preventDefault();

    const emailInput = document.getElementById("reset-email");
    const email = emailInput.value.trim();


    if (!emailInput.checkValidity()) {
        alert("Please enter a valid email address.");
        return;
    }

    btnSendLink.disabled = true;

    // resetPasswordForEmail sends a reset email and redirects to reset.html
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset.html`,
    });

    if (error) {
        alert(error.message);
        btnSendLink.disabled = false;
        return;
    }

    alert("Check your email for the reset link");
    btnSendLink.disabled = false;
});

