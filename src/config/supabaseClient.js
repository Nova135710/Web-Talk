// imports the library of create client in supabase to be able to interact with the api
import { createClient } from "@supabase/supabase-js";

// supabase anon key and url from VITE_ prefix is what lets vite expose them to browser
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// checks if the variable exists
if (!supabaseUrl) {
  throw new Error("VITE_SUPABASE_URL is required.");
}

if (!supabaseAnonKey) {
  throw new Error("VITE_SUPABASE_ANON_KEY is required.");
}

// supabase client is an object (the client)
export const supabaseClient = createClient(supabaseUrl, supabaseAnonKey);