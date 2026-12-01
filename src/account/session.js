import { supabaseClient } from "../config/supabaseClient.js";

// check if user had existing session then login directly
const { data } = await supabaseClient.auth.getSession();

if (data.session) {
  window.location.replace("/homePage.html");
} else {
  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
  script.async = true;
  script.defer = true;
  document.head.appendChild(script);
}