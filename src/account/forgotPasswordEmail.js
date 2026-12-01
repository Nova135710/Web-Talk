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

    // grabs the captcha token from the hidden input that turnstile auto creates in cloudflare
    const captchaToken = document.querySelector('[name="cf-turnstile-response"]')?.value;

    if (!captchaToken) {
      alert("Please complete the CAPTCHA verification");
      return;
    }


    btnSendLink.disabled = true;

    // resetPasswordForEmail sends a reset email and redirects to reset.html
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset.html`,
        captchaToken,
    });

    if (error) {
        alert(error.message);
        console.error(error);
        btnSendLink.disabled = false;
        turnstile.reset();
        return;
    }

    alert("Check your email for the reset link");
    console.log("sucess the link should be is in the user email");
    btnSendLink.disabled = false;
});

