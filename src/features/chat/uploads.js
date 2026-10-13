import imageCompression from "browser-image-compression";
import { state } from "../../state/appState.js";
import { showPopUp } from "../../ui/popup.js";
import { isUserActive } from "../../api/profiles.js";
import { uploadChatFile, createFileMessage } from "../../api/messages.js";
import {
    MAX_IMAGE_SIZE_BYTES,
    MAX_VIDEO_SIZE_BYTES,
    MAX_FILE_SIZE_BYTES,
    DANGEROUS_EXTENSIONS
} from "../../core/constants.js";

export async function uploadFile(file, customType) {
    if (!state.currentChatUuid || !(await isUserActive(state.currentChatUuid))) {
        showPopUp("This user account is currently deactivated, Cannot send message or files");
        return;
    }

    const fileName = file.name.toLowerCase();
    const filePath = `uploads/${Date.now()}-${file.name}`;

    const { data: uploadData, error: uploadError } = await uploadChatFile(filePath, file);
    if (uploadError) {
        console.error("Upload Error:", uploadError.message);
        showPopUp("Upload failed.");
        return;
    }

    const { error: insertError } = await createFileMessage({
        sender_id: state.currentUuid,
        receiver_id: state.currentChatUuid,
        conversation_id: state.currentConversationUuid,
        type: customType,
        file_name: fileName,
        storage_path: uploadData.path,
    });

    if (insertError) {
        console.error("Upload Error:", insertError.message);
        showPopUp("File message failed to save.");
        return;
    }

    showPopUp("File Has Been Sent.");
}

export async function compressImage(file, customType) {
    const options = {
        maxSizeMB: 1,
        useWebWorker: true,
        maxIteration: 2,
    };

    try {
        const compressedFile = await imageCompression(file, options);
        await uploadFile(compressedFile, customType);
    } catch (error) {
        console.error("Image upload failed:", error);
        showPopUp("Image upload failed.");
    }
}

export function initUploads() {
    const fileButton = document.getElementById("btn-message-files");
    const fileInput = document.getElementById("message-files");
    if (!fileButton || !fileInput) return;

    fileButton.addEventListener("click", () => {
        fileInput.click();
    });

    fileInput.addEventListener("change", async function () {
        if (this.files.length === 0) return;

        const file = this.files[0];
        const fileName = file.name.toLowerCase();
        const isDangerous = DANGEROUS_EXTENSIONS.some((ext) => fileName.endsWith(ext));

        if (isDangerous) {
            showPopUp("Executable and script files are not allowed");
            this.value = "";
            return;
        }

        let customType = "file";
        if (file.type.startsWith("image/")) {
            customType = "image";
        } else if (file.type.startsWith("video/")) {
            customType = "video";
        } else if (file.type.startsWith("audio/")) {
            customType = "audio";
        }

        if (customType === "image") {
            if (file.size > MAX_IMAGE_SIZE_BYTES) {
                showPopUp("Image is too large! Maximum raw size allowed is 20MB.");
                this.value = "";
                return;
            }
            compressImage(file, customType);
            this.value = "";
            return;
        } else if (customType === "video") {
            if (file.size > MAX_VIDEO_SIZE_BYTES) {
                showPopUp("Video must be less than 25MB.");
                this.value = "";
                return;
            }
        } else {
            if (file.size > MAX_FILE_SIZE_BYTES) {
                showPopUp("File must be less than 15MB.");
                this.value = "";
                return;
            }
        }

        fileButton.disabled = true;
        await uploadFile(file, customType);
        fileButton.disabled = false;
        this.value = "";
    });
}
