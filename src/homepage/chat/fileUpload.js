import imageCompression from "browser-image-compression";
import { supabaseClient } from "../../config/supabaseClient.js";
import { isUserActive } from "./messages.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";

const fileUploadLimit = 3;

// prepares file upload by adding event listener and safety guards
export function initializeFileUpload() {
    const fileButton = document.getElementById("btn-message-files");
    const fileInput = document.getElementById("message-files");

        // Enable multiple file selection
    if (fileInput) {
        fileInput.multiple = true;
    }

    // safety guard if element is null it crashes
    if (!fileButton || !fileInput) {
        console.error("File upload controls not found");
        return;
    }

    fileButton.addEventListener("click", () => {
        fileInput.click();
    });

    fileInput.addEventListener("change", async function () {
        if (this.files.length === 0) return;

        if (this.files.length > fileUploadLimit) {
            showPopUp(`You can only upload a maximum of ${fileUploadLimit} files.`);
            return;
        }

        if (!appState.isFileSentDone) {
            return;
        }

        // 1. Safety check active chat & deactivated user ONCE before starting
        if (!appState.currentChatUuid || !(await isUserActive(appState.currentChatUuid))) {
            showPopUp("This user account is currently deactivated. Cannot send files.");
            this.value = "";
            return;
        }

        // Convert FileList to a standard Array
        const files = Array.from(this.files);

        // Disable the button while uploading all files
        appState.isFileSentDone = false;
        fileButton.disabled = true;

        try {
            // 2. Loop through each selected file sequentially
            for (const file of files) {
                await handleSingleFileUpload(file);
            }
        } catch (err) {
            console.error("Batch upload error:", err);
            showPopUp("An error occurred during file upload.");
        } finally {
            // 3. Always re-enable button and reset input (so the same file can be uploaded again)
            appState.isFileSentDone = true;
            fileButton.disabled = false;
            this.value = "";
        }
    });

    // Helper: Validates, compresses (if image), and uploads a single file
    async function handleSingleFileUpload(file) {
        const fileName = file.name.toLowerCase();
        const dangerousExtensions = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.com', '.scr', '.vbs'];
        const isDangerous = dangerousExtensions.some(ext => fileName.endsWith(ext));

        if (isDangerous) {
            showPopUp(`File skipped: "${file.name}" is an executable or script.`);
            return;
        }

        // Determine type
        let customType = "file";
        if (file.type.startsWith("image/")) customType = "image";
        else if (file.type.startsWith("video/")) customType = "video";
        else if (file.type.startsWith("audio/")) customType = "audio";

        // Size validation
        if (customType === "image" && file.size > 20 * 1024 * 1024) {
            showPopUp(`Image "${file.name}" exceeds 20MB limit.`);
            return;
        }
        if (customType === "video" && file.size > 25 * 1024 * 1024) {
            showPopUp(`Video "${file.name}" exceeds 25MB limit.`);
            return;
        }
        if (customType === "file" && file.size > 15 * 1024 * 1024) {
            showPopUp(`File "${file.name}" exceeds 15MB limit.`);
            return;
        }

        // Process image compression if it's an image
        let fileToUpload = file;
        if (customType === "image") {
            try {
                const options = { maxSizeMB: 1, useWebWorker: true, maxIteration: 2 };
                fileToUpload = await imageCompression(file, options);
            } catch (compressionError) {
                console.warn(`Compression failed for "${file.name}", uploading original.`, compressionError);
                fileToUpload = file;
            }
        }

        // Upload to Supabase Storage and Insert into Messages Table
        await uploadFile(fileToUpload, customType, file.name);
    }

    async function uploadFile(file, customType, originalFileName) {
        // Generate a unique path to prevent filename collisions
        const sanitizedName = originalFileName.toLowerCase().replace(/[^a-z0-9.]/g, "_");
        const filePath = `uploads/${Date.now()}-${Math.random().toString(36).substring(2, 7)}-${sanitizedName}`;

        // Upload to storage bucket
        const { data: uploadData, error: uploadError } = await supabaseClient.storage
            .from("chat_files")
            .upload(filePath, file);

        if (uploadError) {
            console.error("Upload Error:", uploadError.message);
            showPopUp(`Failed to upload ${originalFileName}`);
            return;
        }

        // Save message record in the database
        const { error: insertError } = await supabaseClient
            .from("messages")
            .insert([
                {
                    sender_id: appState.currentUuid,
                    receiver_id: appState.currentChatUuid,
                    conversation_id: appState.currentConversationUuid,
                    type: customType,
                    file_name: originalFileName,
                    storage_path: uploadData.path,
                },
            ]);

        if (insertError) {
            console.error("Database insert Error:", insertError.message);
            showPopUp("File sent, but failed to record message.");
            return;
        }

        showPopUp(`Sent: ${originalFileName}`);
    }
}