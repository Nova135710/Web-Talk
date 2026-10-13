export function renderText(msg, isMe, timeMessage) {
    const div = document.createElement("div");
    const messageEl = document.createElement("p");
    messageEl.classList.add("mb-0", isMe ? "bg-primary" : "some-class", "p-2");
    messageEl.style.borderRadius = "5px";
    if (!isMe) {
        messageEl.style.backgroundColor = "#4d4d4d";
    }
    messageEl.style.whiteSpace = "pre-wrap";
    messageEl.style.wordBreak = "break-word";
    messageEl.style.maxWidth = "90%";
    messageEl.textContent = msg.message;
    div.append(timeMessage, messageEl);
    return div;
}

export function renderImage(msg, signedUrl, timeMessage, onLoaded) {
    const div = document.createElement("div");
    const image = document.createElement("img");
    image.src = signedUrl;
    image.style.borderRadius = "10px";
    image.loading = "eager";
    image.decoding = "async";
    image.style.width = "250px";
    image.style.cursor = "pointer";
    image.title = "Open image in a new tab";

    if (onLoaded) {
        image.addEventListener("load", onLoaded);
    }
    image.addEventListener("click", () => {
        if (signedUrl) window.open(signedUrl, "_blank", "noopener,noreferrer");
    });

    div.append(timeMessage, image);
    return div;
}

export function renderFile(msg, signedUrl, timeMessage) {
    const div = document.createElement("div");
    const link = document.createElement("p");
    link.classList.add("mb-0", "bg-primary", "p-2");
    link.style.borderRadius = "5px";
    link.style.maxWidth = "90%";

    const anchor = document.createElement("a");
    anchor.style.color = "#DEE3E9";
    anchor.href = signedUrl || "#";
    anchor.textContent = msg.file_name;
    anchor.target = "_blank";
    link.append(anchor);

    div.append(timeMessage, link);
    return div;
}

export function renderVideo(msg, signedUrl, timeMessage, onLoaded) {
    const div = document.createElement("div");
    const video = document.createElement("video");
    video.style.borderRadius = "10px";
    video.style.width = "300px";
    video.controls = true;
    video.preload = "metadata";

    if (onLoaded) {
        video.addEventListener("loadedmetadata", onLoaded);
    }

    const source = document.createElement("source");
    source.src = signedUrl;
    source.type = "video/mp4";
    video.append(source);

    div.append(timeMessage, video);
    return div;
}

export function renderAudio(msg, signedUrl, timeMessage, onLoaded) {
    const div = document.createElement("div");
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";

    if (onLoaded) {
        audio.addEventListener("loadedmetadata", onLoaded);
    }

    const source = document.createElement("source");
    source.src = signedUrl;
    source.type = "audio/mpeg";
    audio.append(source);

    div.append(timeMessage, audio);
    return div;
}

export function renderFallback(msg, timeMessage) {
    const div = document.createElement("div");
    const messageEl = document.createElement("p");
    messageEl.classList.add("mb-0", "bg-primary", "p-1");
    messageEl.style.borderRadius = "5px";
    messageEl.style.whiteSpace = "pre-wrap";
    messageEl.style.wordBreak = "break-word";
    messageEl.style.maxWidth = "90%";
    messageEl.textContent = "Error Message";
    div.append(timeMessage, messageEl);
    return div;
}
