// imports your own client
import { supabaseClient } from "../config/supabaseClient.js";

// uses DOM and gets the creates a const variable of btn-register button
const btnRegister = document.getElementById("btn-register");

const checkBoxPrivacyPolicy = document.getElementById("togglePrivacyPolicy");

// an event listener if button is clicked with async function means the function can pause at await
btnRegister.addEventListener("click", async (event) => {

    // for button tag since its placed inside form tag just to double sure
    event.preventDefault();

    if (checkBoxPrivacyPolicy && !checkBoxPrivacyPolicy.checked) {
        alert("Please agree to the Privacy Policy before creating account");
        return;
    }
    


    // once btn is click grabs the stored values 
    const emailInput = document.getElementById("email");
    const email = emailInput.value.trim();
    const password = document.getElementById("password").value;

    // validation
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

    // creates the user in the supabase auth
    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
           emailRedirectTo: `${window.location.origin}/index.html`,
           captchaToken
        }
    });

    // brach for account created but no sessions or logins yet
    if (error) {
        alert(error.message);
        turnstile.reset();
        return;
    }

    // throws user in the login page after sucess
    if (!data.session) {
        alert("Account created. Please check your email and confirm before logging in.");
        window.location.href = "/index.html";
        return;
    }

    // ?? i feel like this is unecessary and will not be put in used since first time user havent confirmed their email?
    // ?? for google login though its directly login and will detect fast if first time
    alert("Signup successful.");
    window.location.href = "/homePage.html";
});