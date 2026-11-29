import { supabaseClient } from "../config/supabaseClient.js";

const btnLoginEmail = document.getElementById("btn-login-email");

if (btnLoginEmail) {
  btnLoginEmail.addEventListener("click", async (event) => {

    // for button tag since its placed inside form tag just to double sure
    event.preventDefault();

    const emailInput = document.getElementById("email");
    const email = emailInput.value.trim();
    const password = document.getElementById("password").value;

    if (!emailInput.checkValidity() || !password) {
      alert("Please enter a valid email and password.");
      return;
    }

    // grabs the captcha token from the hidden input that turnstile auto creates in cloudflare
    const captchaToken = document.querySelector('[name="cf-turnstile-response"]')?.value;

    if (!captchaToken) {
      alert("Please complete the CAPTCHA verification");
      return;
    }

    // the supabase api that does the signin email
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password,
      options: {captchaToken}
    });

    if (error) {
      alert(error.message);
      turnstile.reset(); // allows user to retry if error
      return;
    }

    if (data.session) {
      window.location.replace("/homePage.html");
    }
  });
};