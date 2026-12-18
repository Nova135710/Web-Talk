import { supabaseClient } from "../config/supabaseClient.js";
import { showPopUp } from "../homepage/ui/popUp.js";

const btnLoginGoogle = document.getElementById("btn-login-google");

if (btnLoginGoogle) {
  btnLoginGoogle.addEventListener("click", async () => {

    // grabs the captcha token from the hidden input that turnstile auto creates in cloudflare
    const captchaToken = document.querySelector('[name="cf-turnstile-response"]')?.value;

    if (!captchaToken) {
      alert("Please complete the CAPTCHA verification");
      return;
    }
    
    // the api for sign in sign up for google
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {

        redirectTo: `${window.location.origin}/index.html`,
        // required to login to provider google
        queryParams: {
          prompt: "select_account"
        }
      }
    });

    if (error) {
      showPopUp(error.message);
      console.error(error.message);
    }
  });
}

